// Roster. height = standing height in stage pixels, measured from each prof's sprite sheet.
// Special timings follow the sprite sheets: 7 frames at 12 fps, fireT = spawn frame / 12.
const F = (n) => n / 12
const DUR = 7 / 12

export const PROFS = [
  {
    id: 'akhilesh', name: 'Prof. Akhilesh', ft: '6 ft', height: 339, build: 'average',
    accent: 0x3fd0ff, css: '#1fa8d8', look: { collar: true },
    speed: 1.0, power: 1.0, reach: 1.0,
    specials: [
      { key: 'special1', name: 'Yagi-Uda Lightning', blurb: 'An antenna bolt across the stage. Short stun.', type: 'beam', dmg: 15, range: 760, stun: 0.45, color: 0x9fe8ff, fireT: F(3), dur: DUR },
      { key: 'special2', name: 'Smith Chart Shield', blurb: 'Reflects every projectile for 2.5 s. |Γ| = 1.', type: 'shield', shieldT: 2.5, color: 0x3fd0ff, fireT: F(1), dur: DUR },
    ],
  },
  {
    id: 'biplab', name: 'Prof. Biplab', ft: '5.5 ft', height: 303, build: 'average',
    accent: 0xffa630, css: '#e8901a', look: { moustache: true },
    speed: 1.08, power: 0.95, reach: 0.92,
    specials: [
      { key: 'special1', name: 'Paneer Butter Masala', blurb: 'A lobbed curry bowl. The splash slows them down.', type: 'lob', dmg: 13, slow: 2.2, color: 0xff8a1f, fireT: F(4), dur: DUR },
      { key: 'special2', name: 'Fish Slap', blurb: 'Pulls a fish out and hurls it. Big knockback.', type: 'proj', kind: 'fish', dmg: 16, speed: 950, kb: 600, color: 0xbfe3ff, fireT: F(4), dur: DUR },
    ],
  },
  {
    id: 'brijesh', name: 'Prof. Brijesh', ft: '5.5 ft', height: 315, build: 'average',
    accent: 0xff5ea8, css: '#e8438f', look: { helmet: true },
    speed: 1.1, power: 0.95, reach: 0.92,
    specials: [
      { key: 'special1', name: 'Cycle Throw', blurb: 'Hurls his whole bicycle. Slow, heavy, huge knockback.', type: 'proj', kind: 'bicycle', dmg: 17, speed: 800, kb: 700, big: true, color: 0xff5ea8, fireT: F(4), dur: DUR },
      { key: 'special2', name: 'Controller Lash', blurb: 'Swings a gamepad on its cable. Dazes for a moment.', type: 'whip', kind: 'controller', dmg: 11, range: 340, stun: 0.6, color: 0xd9d9ff, fireT: F(4), dur: DUR },
    ],
  },
  {
    id: 'meenakshi', name: 'Prof. Meenakshi', ft: '5.5 ft', height: 305, build: 'slim', long: true,
    accent: 0xc77dff, css: '#a855e8', look: { longHair: true, chunni: true },
    speed: 1.08, power: 0.95, reach: 0.95,
    specials: [
      { key: 'special1', name: 'Fourier Wave', blurb: 'A sine wave that keeps draining HP after it lands.', type: 'wave', dmg: 5, drain: 12, speed: 620, color: 0xc77dff, fireT: F(2), dur: DUR },
      { key: 'special2', name: 'Chunni Whip', blurb: 'Long-reach whip that drags them in close.', type: 'whip', kind: 'chunni', dmg: 14, range: 380, pull: true, color: 0xff9be0, fireT: F(4), dur: DUR },
    ],
  },
  {
    id: 'pyari', name: 'Prof. Pyari', ft: '7 ft', height: 381, build: 'bulky',
    accent: 0xff3b30, css: '#e5322a', look: { eyepatch: true },
    speed: 0.86, power: 1.2, reach: 1.15,
    specials: [
      { key: 'special1', name: 'Hulk Smash', blurb: 'Slams the ground. A quake rolls along the floor; jump it.', type: 'ground', dmg: 15, speed: 900, kb: 300, color: 0xffb36b, fireT: F(3), dur: DUR },
      { key: 'special2', name: 'Eye Laser', blurb: 'The eye under the patch. Long, hot and painful.', type: 'beam', dmg: 18, range: 900, fromEye: true, color: 0xff3b30, fireT: F(3), dur: DUR },
    ],
  },
  {
    id: 'sarvana', name: 'Prof. Saravana', ft: '6 ft', height: 339, build: 'round',
    accent: 0x7cff6b, css: '#3fbf2c', look: { belly: true, tuft: true },
    speed: 0.92, power: 1.08, reach: 0.98,
    specials: [
      { key: 'special1', name: 'Wig Boomerang', blurb: 'Throws his wig. It hits going out and coming back.', type: 'boomerang', dmg: 9, speed: 1000, color: 0x2b1a12, fireT: F(3), dur: DUR },
      { key: 'special2', name: 'Op-Amp Stars', blurb: 'Two op-amp ninja stars, one from each hand.', type: 'spread', dmg: 8, speed: 1100, color: 0xd8ffd2, fireT: F(2), second: F(2), dur: DUR },
    ],
  },
  {
    id: 'sparsh', name: 'Prof. Sparsh', ft: '7 ft', height: 381, build: 'tall',
    accent: 0x00f0b5, css: '#00b386', look: { spiky: true },
    speed: 0.95, power: 1.1, reach: 1.15,
    specials: [
      { key: 'special1', name: 'Hardware Throw', blurb: 'A RAM stick, then a 30 cm GPU.', type: 'double', dmg: 8, speed: 1250, color: 0x00f0b5, fireT: F(2), second: F(2), dur: DUR },
      { key: 'special2', name: 'Overclock Charge', blurb: 'Charges across the stage and rams into them.', type: 'dash', dmg: 16, kb: 560, dashT: 0.34, dashSpeed: 1500, color: 0x00f0b5, fireT: F(1), dur: DUR },
    ],
  },
  {
    id: 'tharun', name: 'Prof. Tharun', ft: '6 ft', height: 331, build: 'skinny',
    accent: 0xffe14d, css: '#d4af00', look: { bun: true },
    speed: 1.12, power: 0.9, reach: 1.02,
    specials: [
      { key: 'special1', name: 'Ommm Ripple', blurb: 'A slow meditative ripple. They freeze for 1.4 s.', type: 'ripple', dmg: 6, speed: 520, stun: 1.4, color: 0xffe14d, fireT: F(2), dur: DUR },
      { key: 'special2', name: 'Perceptron', blurb: 'Fires a tiny perceptron. Weights: all damage.', type: 'proj', kind: 'perceptron', dmg: 13, speed: 1100, color: 0xfff3a8, fireT: F(3), dur: DUR },
    ],
  },
  {
    id: 'vinod', name: 'Prof. Vinod', ft: '6.5 ft', height: 359, build: 'average',
    accent: 0xff7af5, css: '#e04fd2', look: { glasses: true },
    speed: 0.98, power: 1.05, reach: 1.06,
    specials: [
      { key: 'special1', name: 'DISCO Notice', blurb: 'A disciplinary notice. Stuns them while the disco ball spins.', type: 'proj', kind: 'notice', dmg: 8, speed: 800, stun: 1.2, paper: true, color: 0xffffff, fireT: F(2), dur: DUR },
      { key: 'special2', name: 'Convolution Clap', blurb: 'A double clap that hits all around him and drains HP.', type: 'aoe', dmg: 12, drain: 8, radius: 300, kb: 600, color: 0xff7af5, fireT: F(3), dur: DUR },
    ],
  },
]

export const PROF = Object.fromEntries(PROFS.map((p) => [p.id, p]))

// victory quotes (TASKS.md 7.2): one is picked at random on a K.O.
export const QUOTES = {
  akhilesh: ['Your impedance was never matched.', 'Gain: high. Your grade: low.', 'Reflection coefficient of that defence? One.'],
  biplab: ['Second helping? I insist.', 'That was a light snack. Class resumes after lunch.', 'Too much masala for you?'],
  brijesh: ['Pedal harder next semester.', 'Game over. Insert another attendance.', 'Ride to the dean’s office. Now.'],
  meenakshi: ['Decomposed into its frequencies.', 'Every signal fades. Yours faster.', 'Phase shifted. Permanently.'],
  pyari: ['That was the gentle version.', 'Hulk tired. Hulk still wins.', 'Eye patch stays on next time. Maybe.'],
  sarvana: ['Gain of a million. Your output: zero.', 'Wig’s back. Your marks aren’t.', 'Virtual short, real knockout.'],
  sparsh: ['Overclocked. You under-performed.', 'Blue screen. Reboot next semester.', 'Not enough RAM for this fight.'],
  tharun: ['Breathe in. You lost. Breathe out.', 'Loss converged. Yours.', 'Ommm… and you’re out.'],
  vinod: ['Disciplinary committee has ruled.', 'Notice served. Attendance: absent.', 'Convolved and dismissed.'],
}
