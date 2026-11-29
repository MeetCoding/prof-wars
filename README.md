# Prof Wars

A Shadow Fight style 1v1 fighting game starring nine IIT Roorkee professors. Students join with just a username, pick a prof, meet in the lobby and fight best-of-three on the Thomason lawn. Shared privately with friends and classmates.

- `frontend/`: React + PixiJS (Vite). Silhouette fighters, 18 specials, bot practice, keyboard and touch controls.
- `backend/`: FastAPI. Username sessions, WebSocket lobby (challenges, quick match, notice board) and fight rooms. The server owns HP, blocking, damage over time, the round timer and the score; each client simulates its own fighter and reports its own hits.

## Run locally

```bash
cd backend && pip install -r requirements.txt && uvicorn main:app --reload
cd frontend && npm install && npm run dev   # uses VITE_API_URL, default http://localhost:8000
```

## Controls

PC players get a "How to fight" card before each match (press H to see it again).
A / D move, Space jump (tap for a short hop, hold for full height), hold W to climb anything with green rails (Space jumps off), S crouch (dodges punches; on a ledge, S drops down), J punch, K kick (hits crouchers), L or Shift block, U and I specials (cost half the energy bar), M hides the ledge and climb markers. Phones get on-screen buttons in landscape.

## Art

`frontend/public/sprites/` holds the Prof Wars art from the project folder's `assets/sprites/`: the half-size character atlases (`characters/<id>@0.5x.*`), weapon sheets, the IIT Roorkee stage layers plus `stage.json`, and the portraits (resized to 220 px). The stage's platforms and climb zones come from `frontend/src/game/stage.json`; keep it in sync with `background/stage.json` if the stage is rebuilt. If an atlas fails to load, that fighter falls back to a drawn silhouette.

## Notes

Lobby data and win/loss records live in memory, so they reset when the server restarts (Render's free plan sleeps after 15 idle minutes; the first visit after that takes about 30 s to wake it).
