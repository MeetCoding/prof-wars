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
A / D move, W, ↑ or Space jump (hold for a full jump onto a roof, tap for a short hop), S crouch (dodges punches; on a roof, S drops down), J punch, K kick (hits crouchers), L or Shift block, U and I specials (cost half the energy bar). Phones get on-screen buttons in landscape.

## Stage

A low IIT Roorkee skyline drawn as pixel art by `tools/stage/build_stage.py`: Mahatma Gandhi Central Library, the James Thomason Building (wings, portico, dome drum and clock lantern), the ECE tower and a Kanvinde-style Civil Engineering block. Every roof is one full jump above the ground or the step below it; only the ECE tower has steps, on alternating sides. The script writes the layers to `frontend/public/sprites/background/` and the platform list to `frontend/src/game/stage.json`; rerun it after editing the layout.

## Art

`frontend/public/sprites/` also holds the Prof Wars character atlases (`characters/<id>@0.5x.*`), weapon sheets and portraits (resized to 220 px) from the project folder's `assets/sprites/`. If an atlas fails to load, that fighter falls back to a drawn silhouette.

## Notes

Lobby data and win/loss records live in memory, so they reset when the server restarts (Render's free plan sleeps after 15 idle minutes; the first visit after that takes about 30 s to wake it).
