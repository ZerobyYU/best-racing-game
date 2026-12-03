// Sunset Grand Prix — the numbers every other file agrees on.
//
// Tuning, palette, the four drivers and the loop's waymarks live here, so a
// balance change is one edit instead of a hunt through the physics and the
// paint. Nothing in this file knows how a race is drawn or stepped.

export const TICK = 1 / 60; // fixed physics step, seconds
export const VIEW_W = 1280; // logical playfield, px
export const VIEW_H = 720;
export const LAPS = 3;

// --- the loop ---------------------------------------------------------------
export const TRACK_HALF = 46; // asphalt half-width
export const KERB = 7; // red/white band outside the asphalt
export const RUNOFF = 50; // grass a car may stray over past the kerb
export const SAMPLES = 360; // spline samples around the loop

// Waymarks, clockwise from the top straight. The start/finish line crosses
// the loop at the first one, and the cars grid up just behind it. The loop
// is inset from the frame so a car pinned against the outer wall — the
// farthest it can ever stray — still stays on screen.
export const WAYMARKS = [
  [622, 121], [815, 107], [980, 124], [1091, 193],
  [1109, 307], [1054, 422], [1100, 518], [999, 589],
  [824, 571], [658, 606], [484, 584], [327, 611],
  [189, 554], [134, 430], [189, 325], [139, 219],
  [244, 144], [438, 114],
];

// --- driving ----------------------------------------------------------------
export const CAR_LENGTH = 26;
export const CAR_WIDTH = 14;
export const CAR_RADIUS = 11; // collision circle
export const TOP_SPEED = 305; // px/s, on asphalt
export const GRASS_TOP = 135; // px/s, on grass
export const ACCEL = 265; // px/s^2
export const BRAKE = 430; // px/s^2
export const REVERSE_TOP = 95;
export const STEER_RATE = 2.7; // rad/s at full lock
export const DRAG = 0.32; // 1/s, rolling drag on asphalt
export const GRASS_DRAG = 1.1; // 1/s extra on grass
export const KMH = 0.92; // px/s -> km/h on the speedo

// --- drivers ----------------------------------------------------------------
export const DRIVERS = [
  { name: 'YOU', number: 7, body: '#e5484d', trim: '#a92a2e', player: true },
  { name: 'NOVA', number: 19, body: '#2f7fe0', trim: '#1d56a0' },
  { name: 'EMBER', number: 27, body: '#f08a1d', trim: '#b25f0a' },
  { name: 'MINT', number: 95, body: '#2fae6e', trim: '#1c7a4a' },
];

// --- palette ----------------------------------------------------------------
export const PALETTE = {
  grassA: '#5da244',
  grassB: '#54973d',
  infield: '#68b24e',
  asphalt: '#4b4b4d',
  asphaltEdge: '#333335',
  kerbRed: '#e23b2e',
  kerbWhite: '#f2ede2',
  centreLine: '#e8e4d8',
  stand: '#7a4fd0',
  standRoof: '#5b34a8',
  crowd: ['#ffd23e', '#ff5d8f', '#4dd0e1', '#ffffff', '#ff9f43'],
  pond: '#4aa8d8',
  pondHi: '#7cc4e8',
  sand: '#e8d28a',
  tree: '#2e7d32',
  treeHi: '#57b25e',
  treeShade: '#1b5e20',
  hud: 'rgba(8, 24, 14, 0.78)',
  hudText: '#f4f1e6',
  accent: '#ffd23e',
};

// --- scenery ----------------------------------------------------------------
export const STAND = { x: 548, y: 210, w: 168, h: 30 };
export const POND = { x: 655, y: 460, rx: 95, ry: 46 };
export const SAND = { x: 370, y: 480, rx: 60, ry: 36 };
export const MINIMAP = { x: 415, y: 248, w: 170, h: 110 };

// Trees as [x, y, radius]. They sit clear of the loop, the stand, the pond,
// the sand and the minimap — check the screenshots if one ever lands on
// asphalt after a track change.
export const TREES = [
  [280, 220, 16], [340, 285, 15], [430, 200, 14], [760, 280, 16],
  [850, 335, 15], [950, 255, 14], [300, 420, 16], [520, 500, 15],
  [700, 500, 14], [880, 470, 16], [240, 480, 14], [960, 210, 13],
  [45, 45, 15], [1235, 45, 15], [45, 675, 16], [1235, 675, 16],
  [35, 300, 14], [35, 520, 15], [1245, 180, 14], [1245, 480, 15],
  [180, 45, 13], [1100, 45, 13], [60, 120, 13], [700, 180, 12],
];

// --- computer rivals --------------------------------------------------------
// Each rival rolls its own cornering lookahead and pace from the race seed,
// so the same seed always races the same way and a new seed shuffles the
// pack. The lookahead is how far ahead on the loop a rival aims its nose.
export const AI_LOOKAHEAD_MIN = 62;
export const AI_LOOKAHEAD_MAX = 118;
export const AI_PACE_MIN = 0.94;
export const AI_PACE_MAX = 1.0;
export const RUBBER_BAND = 0.07; // pace swing when the pack stretches out
export const RUBBER_RANGE = 150; // px of gap that earns the full swing

// Grid slots behind the line: how far back, and how far sideways. The
// player takes the last slot, so there is always something to chase.
export const GRID = [
  { back: 24, side: -18 },
  { back: 46, side: 18 },
  { back: 68, side: -18 },
  { back: 90, side: 18 },
];
