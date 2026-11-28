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

A / D move, W jump (onto the Thomason ledge or the ECE balcony), S crouch (dodges punches; S on a ledge drops down), J punch, K kick (hits crouchers), L block, U and I specials (cost half the energy bar). Phones get on-screen buttons in landscape.

## Using the pixel-art sprites

Copy `assets/sprites/characters/*` from the prof-wars project folder into `frontend/public/sprites/characters/` and `assets/sprites/portraits/*` into `frontend/public/sprites/portraits/`. Fighters switch from silhouettes to the atlases automatically (`<id>@0.5x.json` is preferred).

## Notes

Lobby data and win/loss records live in memory, so they reset when the server restarts (Render's free plan sleeps after 15 idle minutes; the first visit after that takes about 30 s to wake it).
