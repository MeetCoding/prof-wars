// Prof Wars move data (TASKS.md 6.1). Frames are at 60 fps.
//   startup  frames before the hitbox comes out
//   active   frames the hitbox is out
//   recovery frames after it, before you can act again (a light can cancel earlier, see `cancel`)
//   hitstun / blockstun  frames the victim can't act after being hit / blocking it
//   reach    from the front edge of the body, x H;  band = [low, high] of the attacker's height
//   push     ground pushback on hit;  launch = vertical speed given to the victim (juggle starter)
// Frame advantage on hit / on block = stun - (active left after the hit + recovery). Lights are safe,
// heavies are punishable on block.
export const FPS = 60
const f = (n) => n / FPS

const RAW = {
  punch: { name: 'Light punch', startup: 4, active: 3, recovery: 9, dmg: 5, hitstun: 19, blockstun: 12, reach: 0.32, band: [0.62, 0.92], push: 110, light: true },
  kick: { name: 'Light kick', startup: 6, active: 3, recovery: 11, dmg: 7, hitstun: 21, blockstun: 13, reach: 0.42, band: [0.28, 0.62], push: 150, light: true, low: true },
  hpunch: { name: 'Heavy punch', startup: 12, active: 4, recovery: 18, dmg: 12, hitstun: 24, blockstun: 12, reach: 0.38, band: [0.58, 0.95], push: 900 },
  hkick: { name: 'Heavy kick (launcher)', startup: 14, active: 4, recovery: 22, dmg: 11, hitstun: 30, blockstun: 12, reach: 0.48, band: [0.25, 0.7], push: 260, launch: 980 },
  airkick: { name: 'Air kick', startup: 5, active: 10, recovery: 8, dmg: 8, hitstun: 18, blockstun: 10, reach: 0.4, band: [0.15, 0.62], push: 600, light: true },
  throw: { name: 'Throw (Viva)', startup: 5, active: 3, recovery: 22, dmg: 12, hitstun: 40, blockstun: 0, reach: 0.3, band: [0.2, 0.95], push: 900, launch: 520, unblockable: true },
}

export const MOVES = Object.fromEntries(Object.entries(RAW).map(([k, m]) => [k, {
  ...m,
  on: f(m.startup),
  off: f(m.startup + m.active),
  dur: f(m.startup + m.active + m.recovery),
  onHit: m.hitstun - (m.active - 1 + m.recovery),
  onBlock: m.blockstun - (m.active - 1 + m.recovery),
}]))

export const MELEE = new Set(['punch', 'kick', 'hpunch', 'hkick', 'airkick'])
export const ATTACKS = new Set([...MELEE, 'throw'])

// stun the victim takes from anything that isn't in the table (specials, supers)
export const SPECIAL_HITSTUN = 22
export const SPECIAL_BLOCKSTUN = 14

// defensive moves
export const PARRY_WINDOW = f(6) // block pressed this close before a hit = parry
export const PARRY_LOCK = 0.3 // a whiffed parry can't be retried for this long (blocking still works)
export const PARRIED_STAGGER = f(14) // the parried attacker is frozen this long
export const BACKDASH = { dur: 0.3, speed: 980, invuln: f(8) }
export const FORWARD_DASH = { dur: 0.22, speed: 900 }
export const ROLL = { dur: f(23), speed: 720, invuln: f(14) }
export const DOUBLE_TAP = 0.25

// damage scaling per hit in a combo, juggle limit
export const comboScale = (n) => Math.max(0.3, 1 - 0.1 * (n - 1))
export const JUGGLE_LIMIT = 3
// a heavy chained from a light that hit (light, light, heavy) starts this far into its wind-up
export const CHAIN_SKIP = 8 / FPS

// meter: 3 bars of 50
export const BAR = 50
export const METER_MAX = 150
export const METER = { hit: 8, blockedHit: 4, takeHit: 5, blockHit: 3, parry: 12.5, forwardPerSec: 3 }
export const SPECIAL_COOLDOWN = 1.6

// Final Exam supers, one per prof
export const SUPERS = {
  akhilesh: "Maxwell's Wrath", biplab: 'Thali Tsunami', brijesh: 'Tour de Campus', meenakshi: 'Inverse Transform',
  pyari: 'Total Eclipse', sarvana: 'Wig Storm', sparsh: 'Overclock', tharun: 'Deep Learning', vinod: 'Disco Inferno',
}
export const SUPER = { dmg: 30, range: 1000, freeze: 0.65, fireT: 0.7, dur: 1.15, hitstun: 70, launch: 900, push: 700 }
