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

PC players get a "How to fight" card before each match (press H to see it again); Esc opens the pause menu (resume, controls, volume, leave).

| Action | Keys |
| --- | --- |
| Move / jump | A D or ← →; W, ↑ or Space (hold for a full jump, tap for a hop). Works mid punch or kick |
| Light / heavy punch | tap J / hold J |
| Light / heavy kick | tap K / hold K (the heavy kick launches) |
| Throw ("Viva") | J + K together; beats block; throw at the same time to tech |
| Block / parry | hold L or Shift / tap it just before a hit |
| Roll / dash | S + L / double-tap a direction (backdash away from them) |
| Specials | U, I (recharge on their own); hold for the EX version (1 bar) |
| Final Exam super | U + I with 3 full bars |

Light, light, heavy chains into a combo (damage scales down per hit, juggles stop after 3). The 3-bar meter fills from attacking, blocking, parrying and walking forward. Under 25% health you get one Supplementary: +10% damage and half a bar. Phones get on-screen buttons in landscape (hold a button for the heavy or EX version).

## Stage

The campus is endless: the stage tile (3840 px) repeats to the left and right and every layer is drawn to tile seamlessly, so the buildings cycle as you run. Fights happen inside a sliding arena about 2300 px wide that follows the fighters, so corners still exist; fighters can overlap and pass through each other. Sound effects are synthesised in WebAudio (`src/game/audio.js`), no recordings. The music is generated too (`src/game/music.js`): a tanpura drone, a Karplus-Strong sitar, dhol and tabla, and chiptune bass and arps, with more layers as a round gets close.

New players can take the **Lectures** from the lobby: nine short guided lessons, from walking to the Final Exam super. The pause menu has a move list with frame data, and the report card after a fight shows your stats and one tip.

A low IIT Roorkee skyline in pixel art (3 px grid, lit from the upper right), drawn by `tools/stage/build_stage.py`: Mahatma Gandhi Central Library, the James Thomason Building (wings, portico, dome drum and clock lantern), the ECE tower and a Kanvinde-style Civil Engineering block, with a thick ground band (paving, kerb, lawn, soil), campus props (cycles, notice board, chai stall, bench, bins, scooter) and leaf-cluster trees. Every roof is one full jump above the ground or the step below it; only the ECE tower has steps, on alternating sides. The script writes the layers (sky, clouds, hills, far campus, trees, play, front and the parallax-1.25 foreground sprites) to `frontend/public/sprites/background/` and the platform list to `frontend/src/game/stage.json`; rerun it after editing the layout. The flag, fest banner, birds, falling leaves, drifting clouds and sun shafts are animated live in `src/game/stage.js`.

The camera frames fights tight and low (about 1.25x, feet ~78% down the screen) so tall buildings run off the top, zooms in a little when the fighters are close and zooms out when they split up or climb.

## Modes and features

- **Online:** Quick match, private rooms by 4-letter code, spectating any fight from the lobby, and a 15 s reconnect window. Ranked online fights move your **CGPA** (an Elo rating shown on a 0–10 scale) and score for your batch on the weekly **ECE batch ladder**. Prof Wars is made for ECE students. The server validates every reported hit.
- **Offline:** practice against a bot, **Semester Mode** (8 fights to the Director), **Tug of War**, the **Training room** (dummy settings, record and playback, hitboxes, frame data), **local versus** for 2 players on one keyboard or gamepads, and a 3–4 player **free-for-all**.
- **Stages:** Main Building, Central Library, Bhawan Mess, ECE Lab, Cricket Ground, Convocation Hall and Thomso Night (`tools/stage/build_stageset.py`). Offline fights on four of them have hazards: falling books and a silence meter, food throws, a Tesla coil, stray cricket balls. Online fights get a random stage with hazards off.
- **Daily:** an event of the day for offline fights (Exam Week double damage, and others), plus three daily challenges that earn merit points for the **Locker**: outfit recolours, titles and your victory quote.
- **Fullscreen:** fights open fullscreen (on your first key press if the fight was started by the server) and return to a window afterwards; phones lock to landscape where allowed.
- **Options:** key remapping, colour-blind-safe player colours, and screen shake and effects sliders.
- **Accounts:** an optional pass phrase protects your name. Records live in Supabase behind the game server: `backend/db.py` needs `SUPABASE_URL`, `SUPABASE_KEY` and `PW_SERVER_SECRET`, and without them the server keeps stats in memory.
- **K.O. clips:** the report card offers the last few seconds of the fight as an MP4 (or WebM) to share.

## Art

Fighters come from the sprite builder (`tools/sprite-builder/`, kept outside this repo): it writes 1x sheets plus a head mask to `tools/sprites/src/`. `tools/sprites/polish_sprites.py` turns those into the game atlases `frontend/public/sprites/characters/<id>.png/json` (face lighting matched to the stage, head outline, chin shadow, sel-out outline, top rim light) at 2/3 scale, so every art pixel is exactly 3 world px. Effects render into a low-res layer (one texel per stage pixel) and are scaled up with nearest-neighbour, so they share the same grid. Weapon sheets and portraits (220 px) live next to them; if an atlas fails to load, that fighter falls back to a drawn silhouette.

## Notes

Lobby data and win/loss records live in memory, so they reset when the server restarts (Render's free plan sleeps after 15 idle minutes; the first visit after that takes about 30 s to wake it).
