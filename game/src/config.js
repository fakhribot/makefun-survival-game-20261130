// Every tuning number and colour for Ember Isle, in one place.
// The world is a fixed 2560 by 1600 island; the renderer shows a 1280 by 720
// window of it and a camera follows the player, so no rule below depends on
// the browser window size.

export const VIEW = { width: 1280, height: 720 };

export const WORLD = { width: 2560, height: 1600 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** One full day: 90 seconds of daylight, then 60 seconds of night. */
export const DAY_LENGTH = 90;
export const NIGHT_LENGTH = 60;
export const CYCLE = DAY_LENGTH + NIGHT_LENGTH;

/** Survive this many nights and the game is won. */
export const NIGHTS_TO_WIN = 5;

export const PLAYER = {
  radius: 20,
  speed: 235,
  maxHp: 100,
  maxHunger: 100,
  axeDamage: 10,
  axeRange: 115,
  axeCooldown: 0.35,
  invulnerable: 1.0,
  gatherRange: 115,
};

export const HUNGER = {
  /** Hunger points lost per second while awake and moving. */
  drainPerSecond: 0.45,
  /** Health lost per second once hunger hits zero. */
  starvePerSecond: 2,
  berryRestore: 26,
  berryHeal: 4,
};

export const COLD = {
  /** Health lost per second at night, away from any fire or shelter. */
  perSecond: 1.0,
  /** A lit torch halves the cold instead of stopping it. */
  torchFactor: 0.5,
};

export const WOLF = {
  radius: 18,
  hp: 30,
  speed: 148,
  biteDamage: 10,
  biteRange: 36,
  biteCooldown: 1.1,
  /** Wolves keep this far from a burning campfire. */
  fireKeepAway: 250,
};

export const RESOURCE = {
  treeHits: 3,
  rockHits: 3,
  /** Seconds before a picked bush grows its berries back. */
  bushRegrow: 45,
};

export const CRAFT = {
  campfire: { wood: 5, stone: 3, lightRadius: 280, warmRadius: 280 },
  shelter: { wood: 8, stone: 2, healRadius: 110, healPerSecond: 3.0 },
  torch: { wood: 2, lightRadius: 190 },
};

export const PALETTE = {
  grassDay: '#7fae5a',
  grassNight: '#2c4636',
  grassDusk: '#8a7a4e',
  dirt: '#a98d64',
  water: '#4f8fb5',
  waterNight: '#274b63',
  pine: '#2e6b3a',
  pineDark: '#245430',
  trunk: '#6b4a2b',
  rock: '#8d8d94',
  rockDark: '#6f6f76',
  berry: '#d84a5a',
  bush: '#3f7a34',
  player: '#e8b64c',
  playerCoat: '#b3543a',
  wolf: '#7a756e',
  wolfDark: '#57524c',
  fireCore: '#ffd34d',
  fireMid: '#ff8c2e',
  fireEdge: '#e5532e',
  hudPanel: 'rgba(20, 26, 22, 0.78)',
  hudText: '#f2ead8',
  hudMuted: '#c9bd9f',
  barHp: '#d84a4a',
  barHunger: '#e8a13c',
  barBack: 'rgba(0, 0, 0, 0.55)',
  nightOverlay: 'rgba(8, 14, 38, 0.72)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
