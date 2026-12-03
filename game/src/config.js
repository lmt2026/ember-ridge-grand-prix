// Ember Ridge Grand Prix — tuning constants, the circuit and the four cars.
// Every number here is ours: the track shape, the car roster and the feel of the race.

export const GAME = {
  title: 'Ember Ridge Grand Prix',
  laps: 3,
  trackWidth: 116,
  canvasWidth: 1280,
  canvasHeight: 720,
};

// The circuit, as control points on a 3200 x 2200 world map. A closed loop with a
// long start straight, a tight hairpin, fast sweepers and a twisty infield — a shape
// you can recognise from the minimap alone. The list starts mid-way along the
// start straight, so the grid behind the line faces down a straight, not into a
// corner: the lap starts where the road runs east.
export const TRACK_POINTS = [
  [1500, 1820], [2050, 1900], [2550, 1780], [2850, 1500], [2900, 1150],
  [2700, 900], [2350, 950], [2150, 1250], [1800, 1350], [1500, 1100],
  [1350, 750], [1500, 420], [1900, 300], [2350, 350], [2750, 400], [2800, 620],
  [2500, 760], [2100, 700], [1750, 500], [1300, 480], [950, 650],
  [700, 950], [550, 1300], [350, 1500], [400, 1750], [900, 1850],
];

// Two boost pads on the racing line: world position along the lap (0..1) and side offset.
export const BOOST_PADS = [
  { progress: 0.05, offset: -18 },
  { progress: 0.5, offset: 14 },
];

// The four cars. The player is EMBER-7; the other three are AI rivals with their own
// silhouette, colour, top speed and cornering nerve.
export const CARS = [
  { name: 'EMBER-7',  color: '#ff5a2a', dark: '#a32e0e', accent: '#ffd23e', isPlayer: true,  topSpeed: 560, accel: 330, grip: 1.9 },
  { name: 'AZURE-3',  color: '#22b8e6', dark: '#0d6d8c', accent: '#e8fbff', isPlayer: false, topSpeed: 545, accel: 315, grip: 1.85 },
  { name: 'VIOLET-9', color: '#9b5cff', dark: '#542a9e', accent: '#ffd6ff', isPlayer: false, topSpeed: 552, accel: 322, grip: 1.8 },
  { name: 'LIME-5',   color: '#7ddb29', dark: '#3f7d10', accent: '#f2ffd6', isPlayer: false, topSpeed: 538, accel: 308, grip: 1.9 },
];

// World decoration, scattered once per seed so every run of the same seed looks alike.
export const DECOR = {
  cactus: 46,
  rock: 60,
  dune: 26,
  banner: 8,
};

// Visual palette for the polished render: desert tones, boost glow and the
// speed readout's colour ramp. Gameplay numbers above are untouched.
export const PALETTE = {
  sandTop: '#f0ac58',
  sandMid: '#e29a4c',
  sandLow: '#cd7f3c',
  boostCyan: '#40e0ff',
  boostCyanBright: '#78ebff',
  speedLow: '#ffffff',
  speedMid: '#ffd23e',
  speedHigh: '#ff9a3d',
  speedMax: '#ff5a2a',
  mesa: '#b0703f',
  mesaTop: '#d99a5b',
  cactusFlower: '#ff7eb0',
};

// Speed shown to the player: world units per second become km/h at this scale.
export const KMH_PER_UNIT = 0.62;
