import STAGE from './stage.json'

// World = the IIT Roorkee stage from assets/sprites/background/stage.json (3840 x 2160, view 1920 x 1080).
export { STAGE }
export const WORLD_W = STAGE.world.w
export const WORLD_H = STAGE.world.h
export const VIEW_W = STAGE.view.w
export const VIEW_H = STAGE.view.h
export const FLOOR = STAGE.floor_y
// the campus repeats forever to the left and right: one stage tile is WORLD_W wide
export const wrapX = (x) => ((x % WORLD_W) + WORLD_W) % WORLD_W
// kept for older code paths; there are no walls in the endless campus
export const WALL_L = -Infinity
export const WALL_R = Infinity
export const GRAVITY = 3600
export const JUMP_V = 1800 // full jump ~470 px: every roof is one jump above the ground or the step below it
export const WALK = 470
export const CLIMB = 430
export const SPECIAL_COST = 50
// distance scale for specials (tuned when fighters were ~0.8x their sprite height)
export const K = 1.25

// one-way platforms: land from above, drop through with down
export const PLATFORMS = STAGE.platforms.map((p) => ({ x0: p.x, x1: p.x + p.w, y: p.y, name: p.name }))
// is world x (any tile) over platform p, give or take pad px?
export const overPlatform = (p, x, pad = 0) => { const lx = wrapX(x); return lx >= p.x0 - pad && lx <= p.x1 + pad }
// columns, drainpipes, the tower ladder and the dome ribs: hold up to climb
// neighbouring columns of a portico merge into one wide climbable face
export const CLIMBS = STAGE.climb_zones
  .map((z) => ({ x0: z.x, x1: z.x + z.w, y0: z.y, y1: z.y + z.h, name: z.name }))
  .sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)
  .reduce((out, z) => {
    const last = out.at(-1)
    if (last && Math.abs(last.y0 - z.y0) < 20 && Math.abs(last.y1 - z.y1) < 20 && z.x0 - last.x1 < 28) last.x1 = Math.max(last.x1, z.x1)
    else out.push({ ...z })
    return out
  }, [])

export const SPAWN = [WORLD_W / 2 - 420, WORLD_W / 2 + 420]
