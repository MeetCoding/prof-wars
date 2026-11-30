"""Prof Wars backend: username-only sessions, a WebSocket lobby and 1v1 fight rooms.

Netcode model (kept simple for a friends-only game):
  * each client simulates its own fighter and streams its state (~20 Hz), which the
    server relays to the opponent;
  * the attacking client detects its own hits and reports them; the server owns HP,
    blocking reduction, damage-over-time, the round timer and the score.
"""
from __future__ import annotations

import asyncio
import os
import re
import secrets
import time
from dataclasses import dataclass, field
from typing import Optional

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

import db

PROFS = {"akhilesh", "biplab", "brijesh", "meenakshi", "pyari", "sarvana", "sparsh", "tharun", "vinod"}
NAME_RE = re.compile(r"^[A-Za-z0-9_.\- ]{2,16}$")
ROUND_TIME = 60
ROUNDS_TO_WIN = 2
MAX_HP = 100
MAX_HIT = 40  # a Final Exam super can deal 36

app = FastAPI(title="Prof Wars")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------- state
@dataclass
class Stats:
    wins: int = 0
    losses: int = 0


@dataclass(eq=False)  # identity equality, so players can sit in sets (spectators)
class Player:
    name: str
    token: str
    prof: str = "akhilesh"
    ws: Optional[WebSocket] = None
    status: str = "idle"  # idle | queue | fighting | practice
    room: Optional["Room"] = None
    side: int = 0
    invites_sent: set = field(default_factory=set)
    watching: Optional["Room"] = None  # spectating this room
    hosting: Optional[str] = None  # private room code waiting for a guest
    last_seen: float = field(default_factory=time.time)
    profile: dict = field(default_factory=dict)
    look: dict = field(default_factory=dict)  # cosmetics: palette, title, quote index  # from Supabase: cgpa, wins, losses, streaks

    @property
    def key(self) -> str:
        return self.name.lower()

    async def send(self, msg: dict) -> None:
        if self.ws is None:
            return
        try:
            await self.ws.send_json(msg)
        except Exception:
            pass


players_by_token: dict[str, Player] = {}
players_by_name: dict[str, Player] = {}
stats: dict[str, Stats] = {}
queue: list[Player] = []
rooms: dict[str, "Room"] = {}
codes: dict[str, Player] = {}  # private room code -> host
RECONNECT_S = 15
CODE_ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ"  # no I or O
# ---------------------------------------------------------------- hit validation (TASKS.md 9)
# Clients report their own hits; the server checks each one against what it has seen before applying it:
# the damage fits the move, the attacker was actually doing that move recently, the two fighters were
# within reach (last reported positions, with slack for latency and knockback), and hits aren't spammed.
MELEE = {  # move: (base damage, reach as a fraction of fighter height) from frontend/src/game/moves.js
    "punch": (5, 0.32), "kick": (7, 0.42), "hpunch": (12, 0.38), "hkick": (11, 0.48), "airkick": (8, 0.40), "throw": (12, 0.30),
}
POWER_MAX = 1.2 * 1.1  # strongest prof, plus the comeback boost
SPECIAL_MAX = 18 * 1.3 * POWER_MAX  # strongest special, EX version
H_MAX = 360  # tallest fighter (world px)
HIT_RATE = 10  # hits per second per attacker, at most


def check_hit(room: "Room", side: int, target: int, dmg: float, move: str) -> Optional[str]:
    now = time.time()
    seen = room.seen[side]
    recent = lambda acts, within: any(now - seen.get(a, 0) <= within for a in acts)
    hits = room.hit_times[side]
    while hits and now - hits[0] > 1.0:
        hits.pop(0)
    if len(hits) >= HIT_RATE:
        return "rate"
    if target == side:  # self-inflicted (life drain recoil, hazards): small amounts only
        return None if dmg <= 15 else "self"
    if move in MELEE:
        base, reach = MELEE[move]
        if dmg > base * POWER_MAX + 0.5:
            return "dmg"
        if not recent(tuple(MELEE), 0.6):  # any attack recently (a hit can beat that frame's state update)
            return "act"
        a, b = room.pos[side], room.pos[target]
        if a and b and (abs(a[0] - b[0]) > reach * H_MAX * 1.25 + 320 or abs(a[1] - b[1]) > 480):
            return "reach"
        return None
    if move == "super":
        return None if dmg <= MAX_HIT and recent(("super",), 2.5) else "super"
    # specials: projectiles and the like can land a while after the cast
    return None if dmg <= SPECIAL_MAX and recent(("special", "super"), 3.0) else "special"


# online fights pick a stage at random; hazards stay off online (tournament rules)
STAGE_IDS = ["campus", "library", "mess", "ecelab", "cricket", "convocation", "thomso"]
chat_log: list[dict] = []


def public(p: Player) -> dict:
    s = stats.setdefault(p.key, Stats())
    pr = p.profile
    room = p.room.id if p.room and not p.room.over else None
    return {"name": p.name, "prof": p.prof, "status": p.status, "wins": pr.get("wins", s.wins), "losses": pr.get("losses", s.losses),
            "cgpa": pr.get("cgpa"), "room": room, "look": p.look, "batch": pr.get("batch")}


def online() -> list[Player]:
    return [p for p in players_by_token.values() if p.ws is not None]


async def broadcast_lobby() -> None:
    roster = sorted((public(p) for p in online()), key=lambda d: d["name"].lower())
    await asyncio.gather(*(p.send({"t": "lobby", "players": roster}) for p in online()))


# ---------------------------------------------------------------- rooms
class Room:
    def __init__(self, a: Player, b: Player):
        self.id = secrets.token_hex(4)
        self.stage = secrets.choice(STAGE_IDS)
        self.p = [a, b]
        self.hp = [MAX_HP, MAX_HP]
        self.score = [0, 0]
        self.round = 0
        self.active = False
        self.time_left = ROUND_TIME
        self.block = [False, False]
        self.shield = [False, False]
        self.parry = [False, False]
        self.ready = [False, False]
        self.over = False
        self.task: Optional[asyncio.Task] = None
        self.dots: list[asyncio.Task] = []
        self.spectators: set[Player] = set()
        self.paused = False  # a player dropped: the clock waits up to RECONNECT_S for them
        self.drop_tasks: dict[int, asyncio.Task] = {}
        self.pos: list[Optional[tuple]] = [None, None]  # last reported (x, y) per side
        self.seen: list[dict] = [{}, {}]  # act -> last time it was reported, per side
        self.hit_times: list[list[float]] = [[], []]
        self.rejected = [0, 0]
        rooms[self.id] = self
        for i, pl in enumerate(self.p):
            pl.room, pl.side, pl.status = self, i, "fighting"

    async def send_all(self, msg: dict) -> None:
        await asyncio.gather(*(pl.send(msg) for pl in [*self.p, *self.spectators]))

    def state(self) -> dict:
        return {"t": "sync", "room": self.id, "hp": self.hp, "score": self.score, "round": self.round,
                "time": self.time_left, "active": self.active, "paused": self.paused,
                "names": [pl.name for pl in self.p], "profs": [pl.prof for pl in self.p]}

    async def spectate(self, sp: Player) -> None:
        self.spectators.add(sp)
        sp.watching, sp.status = self, "watching"
        await sp.send({"t": "spectate", "room": self.id, "stage": self.stage, "a": public(self.p[0]), "b": public(self.p[1])})
        await sp.send(self.state())
        await self.send_all({"t": "spectators", "n": len(self.spectators)})

    async def unspectate(self, sp: Player) -> None:
        self.spectators.discard(sp)
        sp.watching = None
        if sp.status == "watching":
            sp.status = "idle"
        await self.send_all({"t": "spectators", "n": len(self.spectators)})

    async def dropped(self, pl: Player) -> None:
        # give a dropped player RECONNECT_S to come back before it counts as a forfeit
        if self.over:
            return
        self.paused = True
        await self.p[1 - pl.side].send({"t": "opp_drop", "secs": RECONNECT_S})
        async def expire():
            await asyncio.sleep(RECONNECT_S)
            if pl.ws is None and not self.over:
                await self.leave(pl)
        self.drop_tasks[pl.side] = asyncio.create_task(expire())

    async def rejoined(self, pl: Player) -> None:
        t = self.drop_tasks.pop(pl.side, None)
        if t:
            t.cancel()
        opp = self.p[1 - pl.side]
        await pl.send({"t": "match", "room": self.id, "side": pl.side, "stage": self.stage, "you": public(pl), "opp": public(opp), "rejoin": True})
        await pl.send(self.state())
        if not self.drop_tasks:
            self.paused = False
        await opp.send({"t": "opp_back"})

    async def start(self) -> None:
        for i, pl in enumerate(self.p):
            opp = self.p[1 - i]
            await pl.send({"t": "match", "room": self.id, "side": i, "stage": self.stage,
                           "you": public(pl), "opp": public(opp)})
        self.task = asyncio.create_task(self.run())

    async def run(self) -> None:
        # wait for both clients to load and read the controls card (max 15 s)
        for _ in range(150):
            if all(self.ready) or self.over:
                break
            await asyncio.sleep(0.1)
        while not self.over:
            self.round += 1
            self.hp = [MAX_HP, MAX_HP]
            self.time_left = ROUND_TIME
            await self.send_all({"t": "round_start", "round": self.round, "hp": self.hp,
                                 "score": self.score, "time": ROUND_TIME, "countdown": 3})
            await asyncio.sleep(3)
            if self.over:
                return
            self.active = True
            while self.active and not self.over:
                await asyncio.sleep(1)
                if not self.active:
                    break
                if self.paused:
                    continue
                self.time_left -= 1
                await self.send_all({"t": "tick", "time": self.time_left})
                if self.time_left <= 0:
                    winner = -1 if self.hp[0] == self.hp[1] else (0 if self.hp[0] > self.hp[1] else 1)
                    await self.end_round(winner, "time")
            if self.over:
                return
            await asyncio.sleep(3)

    async def end_round(self, winner: int, reason: str) -> None:
        if not self.active:
            return
        self.active = False
        for d in self.dots:
            d.cancel()
        self.dots.clear()
        if winner >= 0:
            self.score[winner] += 1
        await self.send_all({"t": "round_end", "winner": winner, "score": self.score,
                             "reason": reason, "hp": self.hp})
        if max(self.score) >= ROUNDS_TO_WIN:
            await asyncio.sleep(2.5)
            await self.finish(0 if self.score[0] > self.score[1] else 1, "ko")

    async def damage(self, target: int, dmg: float, src: int, move: str, special: bool,
                     fx: dict, proj: Optional[str]) -> None:
        if not self.active:
            return
        dmg = max(0.0, min(float(dmg), MAX_HIT))
        blocked = parried = False
        unblockable = bool(fx.get("unblockable"))
        if self.shield[target] and not unblockable:
            dmg, blocked = 0.0, True
        elif self.parry[target] and target != src and not unblockable:
            dmg, blocked, parried, fx = 0.0, True, True, {}
        elif self.block[target] and target != src and not unblockable:
            dmg *= 0.5 if special else 0.2
            blocked = True
            fx = {k: v for k, v in fx.items() if k in ("kb",)}
            if "kb" in fx:
                fx["kb"] = float(fx["kb"]) * 0.3
        self.hp[target] = max(0, round(self.hp[target] - dmg, 1))
        await self.send_all({"t": "dmg", "target": target, "from": src, "hp": self.hp, "amount": dmg,
                             "blocked": blocked, "parried": parried, "move": move, "fx": fx, "proj": proj})
        drain = float(fx.get("drain", 0) or 0) if not blocked else 0
        if drain > 0:
            self.dots.append(asyncio.create_task(self.dot(target, min(drain, 15), src)))
        if self.hp[target] <= 0:
            await self.end_round(1 - target, "ko")

    async def dot(self, target: int, total: float, src: int) -> None:
        ticks = 6
        try:
            for _ in range(ticks):
                await asyncio.sleep(0.5)
                if not self.active:
                    return
                self.hp[target] = max(0, round(self.hp[target] - total / ticks, 1))
                await self.send_all({"t": "dmg", "target": target, "from": src, "hp": self.hp,
                                     "amount": total / ticks, "blocked": False, "move": "drain", "fx": {}, "proj": None})
                if self.hp[target] <= 0:
                    await self.end_round(1 - target, "ko")
                    return
        except asyncio.CancelledError:
            pass

    async def finish(self, winner: int, reason: str) -> None:
        if self.over:
            return
        self.over = True
        self.active = False
        for d in self.dots:
            d.cancel()
        w, l = self.p[winner], self.p[1 - winner]
        stats.setdefault(w.key, Stats()).wins += 1
        stats.setdefault(l.key, Stats()).losses += 1
        await self.send_all({"t": "match_end", "winner": winner, "score": self.score, "reason": reason,
                             "names": [pl.name for pl in self.p]})
        for pl in self.p:
            pl.room = None
            pl.status = "idle"
        for t in self.drop_tasks.values():
            t.cancel()
        for sp in list(self.spectators):
            sp.watching = None
            sp.status = "idle"
        self.spectators.clear()
        rooms.pop(self.id, None)
        if db.ENABLED:
            asyncio.create_task(self.record(winner, reason))
        await broadcast_lobby()

    async def record(self, winner: int, reason: str) -> None:
        # the server refereed this match, so it is the only thing allowed to write ratings
        a, b = self.p
        try:
            r = await db.record_match(a.name, b.name, a.prof, b.prof, winner, list(self.score), reason)
        except db.DBError as e:
            print("record_match failed:", e)
            return
        a.profile, b.profile = r.get("a") or a.profile, r.get("b") or b.profile
        ch = r.get("change", 0)
        await a.send({"t": "rating", "change": ch, "profile": a.profile})
        await b.send({"t": "rating", "change": -ch, "profile": b.profile})
        await broadcast_lobby()

    async def leave(self, pl: Player) -> None:
        if self.over:
            return
        await self.p[1 - pl.side].send({"t": "opp_left"})
        await self.finish(1 - pl.side, "forfeit")


async def _quiet(coro) -> None:
    try:
        await coro
    except Exception as e:
        print("db:", e)


async def make_match(a: Player, b: Player) -> None:
    for pl in (a, b):
        if pl in queue:
            queue.remove(pl)
        pl.invites_sent.clear()
    room = Room(a, b)
    await room.start()
    await broadcast_lobby()


# ---------------------------------------------------------------- http
class LoginIn(BaseModel):
    username: str
    token: Optional[str] = None
    pin: Optional[str] = None  # optional pass phrase that protects the name across devices


@app.get("/")
def root():
    return {"ok": True, "game": "Prof Wars", "online": len(online())}


@app.get("/api/health")
def health():
    return {"ok": True}


@app.post("/api/login")
async def login(body: LoginIn):
    name = re.sub(r"\s+", " ", body.username.strip())
    if not NAME_RE.match(name):
        raise HTTPException(400, "Use 2–16 letters, numbers, spaces, dots, dashes or underscores.")
    existing = players_by_name.get(name.lower())
    if existing:
        if body.token and secrets.compare_digest(body.token, existing.token):
            return {"token": existing.token, "name": existing.name, "prof": existing.prof, "profile": existing.profile}
        if existing.ws is not None:
            raise HTTPException(409, f"Someone is playing as {existing.name} right now. Pick another name.")
    pin = (body.pin or "").strip()
    if pin and not 4 <= len(pin) <= 64:
        raise HTTPException(400, "A pass phrase needs 4 to 64 characters.")
    profile: dict = {}
    if db.ENABLED:
        try:
            r = await db.login(name, pin)
        except db.DBError as e:
            print("login lookup failed:", e)
            r = {"status": "offline"}
        if r.get("status") == "locked":
            raise HTTPException(403, f"{name} is protected by a pass phrase. Enter it, or pick another name.")
        profile = r.get("profile") or {}
    if existing:
        players_by_token.pop(existing.token, None)
    token = secrets.token_urlsafe(18)
    pl = Player(name=name, token=token, prof=existing.prof if existing else (profile.get("prof") or "akhilesh"), profile=profile)
    players_by_token[token] = pl
    players_by_name[name.lower()] = pl
    return {"token": token, "name": name, "prof": pl.prof, "profile": profile}


@app.get("/api/batches")
async def batches():
    if not db.ENABLED:
        return []
    try:
        return await db.batch_ladder()
    except db.DBError as e:
        print("batch ladder failed:", e)
        return []


@app.get("/api/leaderboard")
async def leaderboard():
    if db.ENABLED:
        try:
            return await db.leaderboard(20)
        except db.DBError as e:
            print("leaderboard failed:", e)
    rows = [{"name": players_by_name[k].name if k in players_by_name else k, "wins": s.wins, "losses": s.losses}
            for k, s in stats.items() if s.wins or s.losses]
    rows.sort(key=lambda r: (-r["wins"], r["losses"]))
    return rows[:20]


# ---------------------------------------------------------------- websocket
@app.websocket("/ws/{token}")
async def ws_endpoint(ws: WebSocket, token: str):
    pl = players_by_token.get(token)
    await ws.accept()
    if pl is None:
        await ws.send_json({"t": "error", "code": "auth", "msg": "Session expired. Enter your name again."})
        await ws.close()
        return
    if pl.ws is not None:  # a second tab takes over the session
        try:
            await pl.ws.send_json({"t": "error", "code": "replaced", "msg": "You opened Prof Wars somewhere else."})
            await pl.ws.close()
        except Exception:
            pass
    pl.ws = ws
    if pl.room is None:
        pl.status = "idle"
    await pl.send({"t": "welcome", "you": public(pl), "chat": chat_log[-30:]})
    if pl.room is not None and not pl.room.over:
        await pl.room.rejoined(pl)
    await broadcast_lobby()
    try:
        while True:
            msg = await ws.receive_json()
            pl.last_seen = time.time()
            await handle(pl, msg)
    except (WebSocketDisconnect, RuntimeError):
        pass
    except Exception:
        import traceback
        traceback.print_exc()
    finally:
        if pl.ws is ws:
            pl.ws = None
            if pl in queue:
                queue.remove(pl)
            if pl.room:
                await pl.room.dropped(pl)
            if pl.watching:
                await pl.watching.unspectate(pl)
            if pl.hosting:
                codes.pop(pl.hosting, None)
                pl.hosting = None
            for other_name in list(pl.invites_sent):
                other = players_by_name.get(other_name)
                if other:
                    await other.send({"t": "invite_cancel", "from": pl.name})
            pl.invites_sent.clear()
            await broadcast_lobby()


async def handle(pl: Player, msg: dict) -> None:
    t = msg.get("t")
    room = pl.room

    # ---- in-fight traffic (hot path first)
    if t == "st" and room:
        if isinstance(msg.get("x"), (int, float)) and isinstance(msg.get("y"), (int, float)):
            room.pos[pl.side] = (msg["x"], msg["y"])
        if isinstance(msg.get("a"), str):
            room.seen[pl.side][msg["a"][:12]] = time.time()
        room.block[pl.side] = bool(msg.get("bl"))
        room.shield[pl.side] = bool(msg.get("sh"))
        room.parry[pl.side] = bool(msg.get("pa"))
        msg["t"] = "opp_st"
        await room.p[1 - pl.side].send(msg)
        if room.spectators:
            sm = {**msg, "t": "spec_st", "side": pl.side}
            await asyncio.gather(*(sp.send(sm) for sp in room.spectators))
        return
    if t == "fx" and room:
        msg["t"] = "opp_fx"
        await room.p[1 - pl.side].send(msg)
        if room.spectators:
            sm = {**msg, "t": "spec_fx", "side": pl.side}
            await asyncio.gather(*(sp.send(sm) for sp in room.spectators))
        return
    if t == "hit" and room:
        target = pl.side if msg.get("self") else 1 - pl.side
        fx = msg.get("fx") if isinstance(msg.get("fx"), dict) else {}
        move = str(msg.get("move", ""))[:24]
        try:
            dmg = float(msg.get("dmg", 0))
        except (TypeError, ValueError):
            return
        why = check_hit(room, pl.side, target, dmg, move)
        if why:
            room.rejected[pl.side] += 1
            if room.rejected[pl.side] in (1, 10, 50):
                print(f"rejected hit from {pl.name}: {why} ({move} {dmg})", flush=True)
            return
        room.hit_times[pl.side].append(time.time())
        await room.damage(target, msg.get("dmg", 0), pl.side, str(msg.get("move", ""))[:24],
                          bool(msg.get("special")), fx, msg.get("proj"))
        return
    if t == "ready" and room:
        room.ready[pl.side] = True
        return
    if t == "leave" and room:
        await room.leave(pl)
        return
    if t == "ping":
        await pl.send({"t": "pong", "ts": msg.get("ts")})
        return

    # ---- private rooms and spectating
    if t == "room_create" and not room:
        if pl.hosting:
            codes.pop(pl.hosting, None)
        code = "".join(secrets.choice(CODE_ABC) for _ in range(4))
        while code in codes:
            code = "".join(secrets.choice(CODE_ABC) for _ in range(4))
        codes[code] = pl
        pl.hosting, pl.status = code, "hosting"
        if pl in queue:
            queue.remove(pl)
        await pl.send({"t": "room_code", "code": code})
        await broadcast_lobby()
        return
    if t == "room_cancel":
        if pl.hosting:
            codes.pop(pl.hosting, None)
            pl.hosting, pl.status = None, "idle"
            await broadcast_lobby()
        return
    if t == "room_join" and not room:
        code = str(msg.get("code", "")).upper().strip()[:4]
        host = codes.get(code)
        if not host or host.ws is None or host is pl or host.room:
            await pl.send({"t": "error", "msg": f"No open room with code {code}. Check the code with your friend."})
            return
        codes.pop(code, None)
        host.hosting = None
        await make_match(host, pl)
        return
    if t == "spectate" and not room:
        target = rooms.get(str(msg.get("room", "")))
        if not target or target.over:
            await pl.send({"t": "error", "msg": "That fight has already ended."})
            return
        if pl.watching:
            await pl.watching.unspectate(pl)
        await target.spectate(pl)
        await broadcast_lobby()
        return
    if t == "unspectate":
        if pl.watching:
            await pl.watching.unspectate(pl)
            await broadcast_lobby()
        return

    # ---- lobby
    if t == "dept":
        # Prof Wars is for ECE students only: the branch is always ECE, the batch is the team
        batch = msg.get("batch") if isinstance(msg.get("batch"), int) else None
        pl.profile = {**pl.profile, "dept": "ECE", "batch": batch}
        if db.ENABLED:
            asyncio.create_task(_quiet(db.set_dept(pl.name, "ECE", batch)))
        await broadcast_lobby()
        return
    if t == "look":
        q = msg.get("quote")
        pl.look = {"palette": str(msg.get("palette") or "default")[:16], "title": str(msg.get("title") or "")[:16],
                   "quote": q if isinstance(q, int) and 0 <= q < 8 else None}
        return
    if t == "prof" and msg.get("prof") in PROFS:
        pl.prof = msg["prof"]
        if db.ENABLED:
            asyncio.create_task(_quiet(db.set_prof(pl.name, pl.prof)))
        await broadcast_lobby()
    elif t == "status" and msg.get("status") in ("idle", "practice") and not room:
        if pl in queue:
            queue.remove(pl)
        pl.status = msg["status"]
        await broadcast_lobby()
    elif t == "queue" and not room:
        if pl not in queue:
            queue.append(pl)
            pl.status = "queue"
        others = [q for q in queue if q is not pl and q.ws is not None]
        if others:
            await make_match(others[0], pl)
        else:
            await broadcast_lobby()
    elif t == "unqueue":
        if pl in queue:
            queue.remove(pl)
        pl.status = "idle"
        await broadcast_lobby()
    elif t == "challenge" and not room:
        other = players_by_name.get(str(msg.get("to", "")).lower())
        if not other or other.ws is None or other is pl:
            await pl.send({"t": "error", "msg": "That player isn't online any more."})
            return
        if other.room:
            await pl.send({"t": "error", "msg": f"{other.name} is in a fight. Try again after it ends."})
            return
        if pl.key in other.invites_sent:  # they already challenged us: start right away
            await make_match(other, pl)
            return
        pl.invites_sent.add(other.key)
        await other.send({"t": "invite", "from": pl.name, "prof": pl.prof})
    elif t == "challenge_cancel":
        other = players_by_name.get(str(msg.get("to", "")).lower())
        pl.invites_sent.discard(str(msg.get("to", "")).lower())
        if other:
            await other.send({"t": "invite_cancel", "from": pl.name})
    elif t == "accept" and not room:
        other = players_by_name.get(str(msg.get("from", "")).lower())
        if not other or other.ws is None or pl.key not in other.invites_sent or other.room:
            await pl.send({"t": "error", "msg": "That challenge expired."})
            return
        await make_match(other, pl)
    elif t == "decline":
        other = players_by_name.get(str(msg.get("from", "")).lower())
        if other:
            other.invites_sent.discard(pl.key)
            await other.send({"t": "declined", "by": pl.name})
    elif t == "chat":
        text = str(msg.get("text", "")).strip()[:140]
        if text:
            entry = {"from": pl.name, "text": text, "ts": time.time()}
            chat_log.append(entry)
            del chat_log[:-60]
            await asyncio.gather(*(p.send({"t": "chat", **entry}) for p in online()))
