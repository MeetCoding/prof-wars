// Roster: heights/builds follow characters/description.txt, moves follow Profs.xlsx + weapon sheets.
// height = standing height in world units (floor-to-head-top). Arena is 1600 x 900.
const H = { '5.5': 250, '6': 275, '6.5': 300, '7': 325 }

export const PROFS = [
  {
    id: 'akhilesh', name: 'Prof. Akhilesh', ft: '6 ft', height: H['6'], build: 'average',
    accent: 0x3fd0ff, css: '#3fd0ff', look: { collar: true },
    speed: 1.0, power: 1.0, reach: 1.0,
    specials: [
      { key: 'special1', name: 'Yagi-Uda Lightning', blurb: 'An antenna bolt across the stage. Short stun.', type: 'beam', dmg: 15, range: 760, stun: 0.45, color: 0x9fe8ff },
      { key: 'special2', name: 'Smith Chart Shield', blurb: 'Reflects every projectile for 2.5 s. |Γ| = 1.', type: 'shield', dur: 2.5, color: 0x3fd0ff },
    ],
  },
  {
    id: 'biplab', name: 'Prof. Biplab', ft: '5.5 ft', height: H['5.5'], build: 'average',
    accent: 0xffa630, css: '#ffa630', look: { moustache: true },
    speed: 1.08, power: 0.95, reach: 0.92,
    specials: [
      { key: 'special1', name: 'Paneer Butter Masala', blurb: 'A lobbed curry bowl. The splash slows them down.', type: 'lob', dmg: 13, slow: 2.2, color: 0xff8a1f },
      { key: 'special2', name: 'Fish Slap', blurb: 'Lunge in and slap with a whole fish. Big knockback.', type: 'lunge', dmg: 18, kb: 650, range: 210, color: 0xbfe3ff },
    ],
  },
  {
    id: 'brijesh', name: 'Prof. Brijesh', ft: '5.5 ft', height: H['5.5'], build: 'average',
    accent: 0xff5ea8, css: '#ff5ea8', look: { helmet: true },
    speed: 1.1, power: 0.95, reach: 0.92,
    specials: [
      { key: 'special1', name: 'Bicycle Charge', blurb: 'Ride straight through them. Knocks them back.', type: 'dash', dmg: 15, kb: 520, dur: 0.55, dashSpeed: 1250, color: 0xff5ea8 },
      { key: 'special2', name: 'Controller Toss', blurb: 'A fast gamepad throw that dazes for a moment.', type: 'proj', dmg: 11, speed: 1300, stun: 0.5, color: 0xd9d9ff },
    ],
  },
  {
    id: 'meenakshi', name: 'Prof. Meenakshi', ft: '5.5 ft', height: H['5.5'], build: 'slim', long: true,
    accent: 0xc77dff, css: '#c77dff', look: { longHair: true, chunni: true },
    speed: 1.08, power: 0.95, reach: 0.95,
    specials: [
      { key: 'special1', name: 'Fourier Wave', blurb: 'A sine wave that keeps draining HP after it lands.', type: 'wave', dmg: 5, drain: 12, speed: 620, color: 0xc77dff },
      { key: 'special2', name: 'Chunni Whip', blurb: 'Long-reach whip that drags them in close.', type: 'whip', dmg: 14, range: 380, pull: true, color: 0xff9be0 },
    ],
  },
  {
    id: 'pyari', name: 'Prof. Pyari', ft: '7 ft', height: H['7'], build: 'bulky',
    accent: 0xff3b30, css: '#ff3b30', look: { eyepatch: true },
    speed: 0.86, power: 1.2, reach: 1.15,
    specials: [
      { key: 'special1', name: 'Ground Shockwave', blurb: 'Stomp a rolling quake along the floor. Jump it.', type: 'ground', dmg: 15, speed: 900, kb: 300, color: 0xffb36b },
      { key: 'special2', name: 'Eye Laser', blurb: 'The eye under the patch. Long, hot and painful.', type: 'beam', dmg: 18, range: 900, fromEye: true, color: 0xff3b30 },
    ],
  },
  {
    id: 'sarvana', name: 'Prof. Saravana', ft: '6 ft', height: H['6'], build: 'round',
    accent: 0x7cff6b, css: '#5fe04d', look: { belly: true, tuft: true },
    speed: 0.92, power: 1.08, reach: 0.98,
    specials: [
      { key: 'special1', name: 'Wig Boomerang', blurb: 'Throws his wig. It hits going out and coming back.', type: 'boomerang', dmg: 9, speed: 1000, color: 0x2b1a12 },
      { key: 'special2', name: 'Op-Amp Stars', blurb: 'Three op-amp ninja stars in a spread.', type: 'spread', dmg: 6, speed: 1100, color: 0xd8ffd2 },
    ],
  },
  {
    id: 'sparsh', name: 'Prof. Sparsh', ft: '7 ft', height: H['7'], build: 'tall',
    accent: 0x00f0b5, css: '#00d9a3', look: { spiky: true },
    speed: 0.95, power: 1.1, reach: 1.15,
    specials: [
      { key: 'special1', name: 'RAM Stick Barrage', blurb: 'Two RAM sticks thrown back to back.', type: 'double', dmg: 7, speed: 1250, color: 0x00f0b5 },
      { key: 'special2', name: 'GPU Overclock Dash', blurb: 'Dash in with a 30 cm GPU and smash.', type: 'dash', dmg: 16, kb: 560, dur: 0.45, dashSpeed: 1400, color: 0x00f0b5 },
    ],
  },
  {
    id: 'tharun', name: 'Prof. Tharun', ft: '6 ft', height: H['6'], build: 'skinny',
    accent: 0xffe14d, css: '#e8c400', look: { bun: true },
    speed: 1.12, power: 0.9, reach: 1.02,
    specials: [
      { key: 'special1', name: 'Ommm Ripple', blurb: 'A slow hypnotic ripple. They freeze for 1.4 s.', type: 'ripple', dmg: 6, speed: 520, stun: 1.4, color: 0xffe14d },
      { key: 'special2', name: 'Perceptron', blurb: 'Fires a tiny perceptron. Weights: all damage.', type: 'proj', dmg: 13, speed: 1100, color: 0xfff3a8 },
    ],
  },
  {
    id: 'vinod', name: 'Prof. Vinod', ft: '6.5 ft', height: H['6.5'], build: 'average',
    accent: 0xff7af5, css: '#f25ce6', look: { glasses: true },
    speed: 0.98, power: 1.05, reach: 1.06,
    specials: [
      { key: 'special1', name: 'DISCO Notice', blurb: 'A disciplinary notice. Stuns them while the disco ball spins.', type: 'proj', dmg: 8, speed: 800, stun: 1.2, paper: true, color: 0xffffff },
      { key: 'special2', name: 'Convolution Clap', blurb: 'A clap that hits everything around him.', type: 'aoe', dmg: 14, radius: 300, kb: 600, color: 0xff7af5 },
    ],
  },
]

export const PROF = Object.fromEntries(PROFS.map((p) => [p.id, p]))
