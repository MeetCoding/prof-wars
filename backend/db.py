"""Supabase persistence for Prof Wars (TASKS.md 8.3): accounts, records, CGPA ranks.

The browser never talks to the database. This server calls secret-gated Postgres functions over
PostgREST (see the `profwars_accounts_stats_ranks` migration): pw_login, pw_record_match,
pw_leaderboard, pw_set_prof. Without the three environment variables below, the game runs exactly
as before with in-memory stats.

  SUPABASE_URL       https://<ref>.supabase.co
  SUPABASE_KEY       the project's publishable (anon) key
  PW_SERVER_SECRET   the value stored in private.config (k = 'server_secret')
"""
from __future__ import annotations

import asyncio
import json
import os
import urllib.error
import urllib.request

URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
KEY = os.environ.get("SUPABASE_KEY", "")
SECRET = os.environ.get("PW_SERVER_SECRET", "")
ENABLED = bool(URL and KEY and SECRET)


class DBError(Exception):
    pass


def _rpc_sync(fn: str, args: dict):
    req = urllib.request.Request(
        f"{URL}/rest/v1/rpc/{fn}",
        data=json.dumps({"p_secret": SECRET, **args}).encode(),
        headers={"apikey": KEY, "Authorization": f"Bearer {KEY}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=6) as r:
            body = r.read()
            return json.loads(body) if body else None
    except urllib.error.HTTPError as e:
        raise DBError(f"{fn}: HTTP {e.code} {e.read()[:200]!r}") from e
    except (urllib.error.URLError, TimeoutError) as e:
        raise DBError(f"{fn}: {e}") from e


async def rpc(fn: str, **args):
    return await asyncio.to_thread(_rpc_sync, fn, args)


async def login(name: str, pin: str | None) -> dict:
    return await rpc("pw_login", p_name=name, p_pin=pin or None)


async def record_match(a: str, b: str, prof_a: str, prof_b: str, winner: int, score: list[int], reason: str) -> dict:
    return await rpc("pw_record_match", p_a=a, p_b=b, p_prof_a=prof_a, p_prof_b=prof_b,
                     p_winner=winner, p_score=score, p_reason=reason)


async def leaderboard(limit: int = 20) -> list:
    return await rpc("pw_leaderboard", p_limit=limit) or []


async def set_prof(name: str, prof: str) -> None:
    await rpc("pw_set_prof", p_name=name, p_prof=prof)


async def set_dept(name: str, dept: str, batch: int | None) -> None:
    await rpc("pw_set_dept", p_name=name, p_dept=dept, p_batch=batch)


async def batch_ladder() -> list:
    return await rpc("pw_batch_ladder") or []
