// Every knob the game turns on lives here: the size of the arena, the shape of
// the circuit, how the cars handle, who is racing, and the colours they wear.
// Nothing in here knows about the browser; the other files read it and act.

export const ARENA = { width: 1280, height: 720 };

// One physics tick, in seconds. The loop runs as many of these as a frame owes,
// so the race feels the same on a fast screen and a slow one.
export const TICK = 1 / 60;

// How many times round the loop before the chequered flag.
export const TOTAL_LAPS = 3;

// Lights on the gantry before the flag drops.
export const LIGHTS = 3;

// The loop itself, driven clockwise: fifteen waymarks the spline threads
// through. Sample 0 is the start line, at the top of the main straight.
export const LOOP_MARKS = [
  [620, 122], [832, 96], [1008, 152], [1118, 292], [1032, 432],
  [1128, 568], [938, 638], [738, 578], [598, 640], [388, 622],
  [208, 568], [132, 418], [248, 288], [172, 168], [382, 98],
];

// Half the width of the tarmac, in pixels.
export const ROAD_HALF = 58;

// Grid slots sit this many centreline samples behind the start line.
export const GRID_OFFSET = 10;

export const HANDLING = {
  length: 40,
  width: 21,
  // Quickest pace on tarmac, pixels per second.
  topSpeed: 310,
  // Quickest pace once the wheels leave the tarmac.
  offroadSpeed: 145,
  throttle: 310,
  braking: 470,
  reverseTop: 120,
  // Full-lock turn, radians per second at full pace.
  steerRate: 3.0,
  // Coasting slowdown on tarmac.
  coast: 0.5,
  // Extra coasting slowdown on grass.
  grassCoast: 1.7,
};

// The field: the player leads the list, the three computer drivers follow.
export const DRIVERS = [
  { tag: 'YOU', paint: '#ff4757', shade: '#b83240', plate: 7, pace: 1.0, robot: false },
  { tag: 'NOVA', paint: '#2f7bff', shade: '#1d55c2', plate: 19, pace: 0.95, robot: true },
  { tag: 'EMBER', paint: '#ff8c2e', shade: '#c25e10', plate: 27, pace: 0.91, robot: true },
  { tag: 'MINT', paint: '#2fd47a', shade: '#1c8a4b', plate: 36, pace: 0.87, robot: true },
];

export const PAINT = {
  surround: '#0c1e15',
  lawnA: '#43a854',
  lawnB: '#3a9a4a',
  middle: '#5cbc6f',
  tarmac: '#40454d',
  tarmacRim: '#2b2f36',
  kerbRed: '#e04536',
  kerbPale: '#f5f2e6',
  centreLine: '#f8f4e0',
  water: '#45a3d8',
  beach: '#ecd27e',
  leaf: '#1f7d36',
  leafDeep: '#14602a',
  stand: '#9b59b6',
  standTop: '#7d3c98',
  ink: '#ffffff',
  softInk: '#d2ecd6',
  glass: 'rgba(9, 24, 15, 0.82)',
  glassRim: 'rgba(255, 255, 255, 0.25)',
  medal: '#ffd32a',
  go: '#2fd47a',
  warn: '#ff4757',
};

export const TYPEFACE = 'system-ui, -apple-system, "Segoe UI", sans-serif';

// localStorage slot for the best finish (this browser only).
export const BEST_SLOT = 'sunset-grand-prix.best';
