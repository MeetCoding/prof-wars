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

PC players get a "How to fight" card before each match (press H to see it again). Esc opens the pause menu (resume, controls, leave); practice fights really pause, online fights keep going.
A / D move (also mid punch or kick), W, ↑ or Space jump (also mid punch or kick) (hold for a full jump onto a roof, tap for a short hop), S crouch (dodges punches; on a roof, S drops down), J punch, K kick (hits crouchers), L or Shift block, U and I specials (cost half the energy bar). Phones get on-screen buttons in landscape.

## Stage

The campus is endless: the stage tile (3840 px) repeats to the left and right and every layer is drawn to tile seamlessly, so the buildings cycle as you run. Fighters can overlap and pass through each other; an arrow at the screen edge points to an opponent who ran out of view.

A low IIT Roorkee skyline in pixel art (3 px grid, lit from the upper right), drawn by `tools/stage/build_stage.py`: Mahatma Gandhi Central Library, the James Thomason Building (wings, portico, dome drum and clock lantern), the ECE tower and a Kanvinde-style Civil Engineering block, with a thick ground band (paving, kerb, lawn, soil), campus props (cycles, notice board, chai stall, bench, bins, scooter) and leaf-cluster trees. Every roof is one full jump above the ground or the step below it; only the ECE tower has steps, on alternating sides. The script writes the layers (sky, clouds, hills, far campus, trees, play, front and the parallax-1.25 foreground sprites) to `frontend/public/sprites/background/` and the platform list to `frontend/src/game/stage.json`; rerun it after editing the layout. The flag, fest banner, birds, falling leaves, drifting clouds and sun shafts are animated live in `src/game/stage.js`.

The camera frames fights tight and low (about 1.25x, feet ~78% down the screen) so tall buildings run off the top, zooms in a little when the fighters are close and zooms out when they split up or climb.

## Art

Fighters come from the sprite builder (`tools/sprite-builder/`, kept outside this repo): it writes 1x sheets plus a head mask to `tools/sprites/src/`. `tools/sprites/polish_sprites.py` turns those into the game atlases `frontend/public/sprites/characters/<id>.png/json` (face lighting matched to the stage, head outline, chin shadow, sel-out outline, top rim light) at 2/3 scale, so every art pixel is exactly 3 world px. Effects render into a low-res layer (one texel per stage pixel) and are scaled up with nearest-neighbour, so they share the same grid. Weapon sheets and portraits (220 px) live next to them; if an atlas fails to load, that fighter falls back to a drawn silhouette.

## Notes

Lobby data and win/loss records live in memory, so they reset when the server restarts (Render's free plan sleeps after 15 idle minutes; the first visit after that takes about 30 s to wake it).
