import STAGE from './stage.json'

// World = the IIT Roorkee stage from assets/sprites/background/stage.json (3840 x 2160, view 1920 x 1080).
export { STAGE }
export const WORLD_W = STAGE.world.w
export const WORLD_H = STAGE.world.h
export const VIEW_W = STAGE.view.w
export const VIEW_H = STAGE.view.h
export const FLOOR = STAGE.floor_y
export const WALL_L = 60
export const WALL_R = WORLD_W - 60
export const GRAVITY = 3600
export const JUMP_V = 1580 // ~345 px jump: reaches the next ledge (gaps are 200-320 px)
export const WALK = 470
export const CLIMB = 430
export const SPECIAL_COST = 50
// distance scale for specials (tuned when fighters were ~0.8x their sprite height)
export const K = 1.25

// one-way platforms: land from above, drop through with down
export const PLATFORMS = STAGE.platforms.map((p) => ({ x0: p.x, x1: p.x + p.w, y: p.y, name: p.name }))
// columns, drainpipes, the tower ladder and the dome ribs: hold up to climb
export const CLIMBS = STAGE.climb_zones.map((z) => ({ x0: z.x, x1: z.x + z.w, y0: z.y, y1: z.y + z.h, name: z.name }))

export const SPAWN = [WORLD_W / 2 - 420, WORLD_W / 2 + 420]
