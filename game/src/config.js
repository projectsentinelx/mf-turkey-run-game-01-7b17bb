// Every tuning number, colour and asset path in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below
// depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 580 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** How many falling things can exist at once; the pool is allocated once, at boot. */
export const POOL_SIZE = 96;

export const PLAYER = {
  width: 64,
  height: 64,
  speed: 420,
  jumpVelocity: -680,
  gravity: 1800,
  invulnerable: 1.2,
  runFrames: 4,
  runFrameTime: 0.12,
};

export const FARMER = {
  width: 80,
  height: 96,
  baseSpeed: 380,
  maxSpeed: 520,
  catchDistance: 40,
  swingCooldown: 1.2,
  swingDuration: 0.45,
  swingReach: 70,
};

export const LIVES = 3;

export const OBSTACLE_KINDS = {
  OVEN: 0,
  KNIFE: 1,
  CLEAVER: 2,
  ROLLING_PIN: 3,
  PUMPKIN: 4,
};

export const OBSTACLE = {
  [0]: { name: 'oven', width: 96, height: 80, speed: 0, points: 0, lethal: true, fixed: true },
  [1]: { name: 'knife', width: 48, height: 16, speed: 320, speedJitter: 80, points: 5, lethal: true },
  [2]: { name: 'cleaver', width: 56, height: 28, speed: 280, speedJitter: 60, points: 8, lethal: true },
  [3]: { name: 'rollingPin', width: 72, height: 18, speed: 240, speedJitter: 40, points: 6, lethal: true, spin: true },
  [4]: { name: 'pumpkin', width: 40, height: 40, speed: 180, speedJitter: 30, points: 0, lethal: false, bouncy: true },
};

export const COLLECTIBLE = {
  CORN: { name: 'corn', width: 28, height: 28, speed: 0, points: 10, glow: '#f2c94c' },
  APPLE: { name: 'apple', width: 24, height: 24, speed: 0, points: 15, glow: '#e5534b' },
  PUMPKIN_PIE: { name: 'pumpkinPie', width: 32, height: 28, speed: 0, points: 25, glow: '#d2691e' },
};

/** Seconds of play per zone, and the last zone index. */
export const ZONES = [
  { name: 'farmyard', bg: '#2d3a2d', ground: '#3d4f3d', accent: '#5a7a5a', duration: 20, obstacleMix: [0.3, 0.4, 0.0, 0.1, 0.2] },
  { name: 'barn', bg: '#3a2d25', ground: '#4a3d33', accent: '#6a4d43', duration: 25, obstacleMix: [0.2, 0.3, 0.2, 0.2, 0.1] },
  { name: 'kitchen', bg: '#2a253a', ground: '#3d334a', accent: '#4d436a', duration: 30, obstacleMix: [0.15, 0.25, 0.25, 0.2, 0.15] },
  { name: 'escape', bg: '#1a3a2a', ground: '#2a4a3a', accent: '#3a6a4a', duration: 999, obstacleMix: [0.05, 0.15, 0.1, 0.1, 0.6] },
];
export const MAX_ZONE = ZONES.length - 1;

export const PALETTE = {
  backdrop: '#11141b',
  sky: { farmyard: '#4a6a4a', barn: '#5a4a3a', kitchen: '#4a3a5a', escape: '#2a5a3a' },
  ground: { farmyard: '#2d3a2d', barn: '#3a2d25', kitchen: '#2a253a', escape: '#1a3a2a' },
  player: '#8a5a3a',
  tail: ['#a0522d', '#c97a3d', '#e8a33c'],
  head: '#d9c9b3',
  wattle: '#e5534b',
  eye: '#1a1a2e',
  farmerBody: '#3d2a1a',
  farmerShirt: '#8b5a3a',
  farmerPants: '#2a2a3a',
  farmerHat: '#1a1a1a',
  farmerBoots: '#1a0a0a',
  knife: '#c9ced6',
  handle: '#7a4a26',
  cleaver: '#b8c0c8',
  cleaverEdge: '#e8eef5',
  oven: '#3a3a3a',
  ovenDoor: '#2a2a2a',
  ovenWindow: '#4a6a8a',
  rollingPin: '#d2a86a',
  rollingPinEnd: '#a87a4a',
  pumpkin: '#d2691e',
  pumpkinStem: '#3a5a2a',
  corn: '#f2c94c',
  cornHusk: '#6a8a4a',
  apple: '#e5534b',
  appleLeaf: '#3a7a3a',
  pumpkinPie: '#c97a3a',
  pieCrust: '#a86a3a',
  panel: '#252b38',
  text: '#eef1f5',
  muted: '#8b93a3',
  gold: '#f2c94c',
  red: '#e5534b',
  green: '#4aa84a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best distance is kept between visits (this browser only). */
export const BEST_KEY = 'turkey-escape.best';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';