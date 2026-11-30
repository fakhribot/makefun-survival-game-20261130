// The world and its rules: day and night, gathering, crafting, wolves,
// hunger, cold and winning or losing. Nothing here touches the canvas or the
// keyboard; render.js draws a state like this one, input.js feeds it moves.

import {
  WORLD, DAY_LENGTH, CYCLE, NIGHTS_TO_WIN, PLAYER, HUNGER, COLD, WOLF,
  RESOURCE, CRAFT,
} from './config.js';
import { makeRng, intBetween, floatBetween } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_WOLF = 'wolf';

const TREE_SPOTS = 78;
const ROCK_SPOTS = 38;
const BUSH_SPOTS = 32;

/** True while the sun is up in this state's clock. */
export function isNight(state) {
  return state.dayTime >= DAY_LENGTH;
}

/** 0 at dawn, 1 at dusk for daylight; 0 at dusk, 1 at dawn for night. */
export function daylight(state) {
  if (!isNight(state)) return 1 - state.dayTime / DAY_LENGTH;
  return (state.dayTime - DAY_LENGTH) / (CYCLE - DAY_LENGTH);
}

function scatter(rng, count, margin) {
  const spots = [];
  for (let i = 0; i < count; i += 1) {
    spots.push({
      x: floatBetween(rng, margin, WORLD.width - margin),
      y: floatBetween(rng, margin, WORLD.height - margin),
    });
  }
  return spots;
}

function farEnough(spot, others, minDist) {
  for (const other of others) {
    const dx = spot.x - other.x;
    const dy = spot.y - other.y;
    if (dx * dx + dy * dy < minDist * minDist) return false;
  }
  return true;
}

/** A fresh world from a seed: the same seed always builds the same island. */
export function createWorld(seed) {
  const rng = makeRng(seed);
  const placed = [{ x: WORLD.width / 2, y: WORLD.height / 2 }];
  const trees = [];
  for (const spot of scatter(rng, TREE_SPOTS, 90)) {
    if (!farEnough(spot, placed, 85)) continue;
    placed.push(spot);
    trees.push({
      kind: KIND_TREE, x: spot.x, y: spot.y, hp: RESOURCE.treeHits,
      maxHp: RESOURCE.treeHits, size: floatBetween(rng, 0.85, 1.25),
      pine: rng() < 0.7,
    });
  }
  const rocks = [];
  for (const spot of scatter(rng, ROCK_SPOTS, 90)) {
    if (!farEnough(spot, placed, 100)) continue;
    placed.push(spot);
    rocks.push({
      kind: KIND_ROCK, x: spot.x, y: spot.y, hp: RESOURCE.rockHits,
      maxHp: RESOURCE.rockHits, size: floatBetween(rng, 0.8, 1.3),
    });
  }
  const bushes = [];
  for (const spot of scatter(rng, BUSH_SPOTS, 90)) {
    if (!farEnough(spot, placed, 95)) continue;
    placed.push(spot);
    bushes.push({
      kind: KIND_BUSH, x: spot.x, y: spot.y, berries: 3, regrow: 0,
      size: floatBetween(rng, 0.9, 1.2),
    });
  }
  // A pond in the north-west and a clearing of flowers in the south-east,
  // so the island reads as one place instead of a flat field.
  const pond = { x: 420, y: 330, rx: 230, ry: 150 };
  const meadow = { x: 2120, y: 1240, rx: 260, ry: 170 };
  return {
    seed,
    rng,
    day: 1,
    dayTime: 8,
    time: 0,
    player: {
      x: WORLD.width / 2, y: WORLD.height / 2 + 40, hp: PLAYER.maxHp,
      hunger: PLAYER.maxHunger, facing: 1, swing: 0, swingCd: 0,
      invuln: 0, torch: false, moving: false,
    },
    inv: { wood: 0, stone: 0, berry: 2 },
    structures: [],
    trees, rocks, bushes, pond, meadow,
    wolves: [],
    particles: [],
    weather: { rain: 0, rainTimer: floatBetween(rng, 25, 60) },
    stats: { gathered: 0, built: 0, wolvesDefeated: 0, eaten: 0, hits: 0 },
    over: null,
    nightSpawned: false,
    log: ['Day 1 — gather wood, stone and berries before dark.'],
  };
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function nearest(list, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const item of list) {
    const d = dist(x, y, item.x, item.y);
    if (d < bestD) { best = item; bestD = d; }
  }
  return best;
}

function aliveResources(state) {
  const out = [];
  for (const t of state.trees) if (t.hp > 0) out.push(t);
  for (const r of state.rocks) if (r.hp > 0) out.push(r);
  for (const b of state.bushes) if (b.berries > 0) out.push(b);
  return out;
}

function pushOutOfSolids(state) {
  const p = state.player;
  for (const t of state.trees) {
    if (t.hp <= 0) continue;
    const d = dist(p.x, p.y, t.x, t.y);
    const min = 26 * t.size + PLAYER.radius - 6;
    if (d > 0 && d < min) {
      p.x = t.x + ((p.x - t.x) / d) * min;
      p.y = t.y + ((p.y - t.y) / d) * min;
    }
  }
  for (const r of state.rocks) {
    if (r.hp <= 0) continue;
    const d = dist(p.x, p.y, r.x, r.y);
    const min = 30 * r.size + PLAYER.radius - 6;
    if (d > 0 && d < min) {
      p.x = r.x + ((p.x - r.x) / d) * min;
      p.y = r.y + ((p.y - r.y) / d) * min;
    }
  }
  p.x = Math.max(30, Math.min(WORLD.width - 30, p.x));
  p.y = Math.max(30, Math.min(WORLD.height - 30, p.y));
}

function burst(state, x, y, color, n, speed) {
  for (let i = 0; i < n; i += 1) {
    const a = state.rng() * Math.PI * 2;
    const v = floatBetween(state.rng, speed * 0.4, speed);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
      life: floatBetween(state.rng, 0.3, 0.7), maxLife: 0.7, color,
      size: floatBetween(state.rng, 2, 4.5),
    });
  }
  if (state.particles.length > 220) state.particles.splice(0, state.particles.length - 220);
}

function say(state, text) {
  state.log.push(text);
  if (state.log.length > 4) state.log.shift();
}

function gather(state, target) {
  const p = state.player;
  if (target.kind === KIND_TREE) {
    target.hp -= 1;
    state.inv.wood += 1;
    state.stats.gathered += 1;
    burst(state, target.x, target.y - 20, '#8a6b3f', 6, 90);
    if (target.hp <= 0) say(state, 'Tree felled — +3 wood in all.');
  } else if (target.kind === KIND_ROCK) {
    target.hp -= 1;
    state.inv.stone += 1;
    state.stats.gathered += 1;
    burst(state, target.x, target.y - 10, '#b9b9c0', 6, 90);
    if (target.hp <= 0) say(state, 'Rock broken — +3 stone in all.');
  } else if (target.kind === KIND_BUSH) {
    target.berries -= 1;
    target.regrow = RESOURCE.bushRegrow;
    state.inv.berry += 1;
    state.stats.gathered += 1;
    burst(state, target.x, target.y - 8, '#d84a5a', 5, 70);
    if (target.berries <= 0) say(state, 'Bush picked clean — berries grow back.');
  }
}

function attackWolf(state, wolf) {
  const p = state.player;
  wolf.hp -= PLAYER.axeDamage;
  state.stats.hits += 1;
  const d = Math.max(1, dist(p.x, p.y, wolf.x, wolf.y));
  wolf.x += ((wolf.x - p.x) / d) * 26;
  wolf.y += ((wolf.y - p.y) / d) * 26;
  burst(state, wolf.x, wolf.y, '#e8e0c8', 7, 120);
  if (wolf.hp <= 0) {
    wolf.dead = true;
    state.stats.wolvesDefeated += 1;
    state.inv.berry += 2;
    say(state, 'Wolf driven off — it dropped 2 berries.');
  }
}

/** Try to build at the player's feet; returns a message for the HUD. */
export function tryCraft(state, kind) {
  const p = state.player;
  if (kind === 'torch') {
    if (p.torch) return 'Torch is already lit.';
    if (state.inv.wood < CRAFT.torch.wood) return 'Need 2 wood for a torch.';
    state.inv.wood -= CRAFT.torch.wood;
    p.torch = true;
    state.stats.built += 1;
    say(state, 'Torch lit — its light halves the night cold.');
    return 'Torch lit.';
  }
  const recipe = CRAFT[kind];
  if (!recipe) return '';
  if (state.inv.wood < recipe.wood || state.inv.stone < recipe.stone) {
    return `Need ${recipe.wood} wood and ${recipe.stone} stone.`;
  }
  for (const s of state.structures) {
    if (s.kind === kind && dist(p.x, p.y, s.x, s.y) < 120) return `A ${kind} is already here.`;
  }
  state.inv.wood -= recipe.wood;
  state.inv.stone -= recipe.stone;
  state.structures.push({ kind, x: p.x + 46 * p.facing, y: p.y + 30, lit: kind === 'campfire' });
  state.stats.built += 1;
  if (kind === 'campfire') say(state, 'Campfire built — its light keeps wolves away.');
  if (kind === 'shelter') say(state, 'Shelter built — rest inside to heal.');
  return kind === 'campfire' ? 'Campfire built.' : 'Shelter built.';
}

function nearFire(state, radius) {
  const p = state.player;
  for (const s of state.structures) {
    if (s.kind === 'campfire' && dist(p.x, p.y, s.x, s.y) < radius) return true;
  }
  return false;
}

function insideShelter(state) {
  const p = state.player;
  for (const s of state.structures) {
    if (s.kind === 'shelter' && dist(p.x, p.y, s.x, s.y) < CRAFT.shelter.healRadius) return true;
  }
  return false;
}

function spawnWolves(state) {
  const p = state.player;
  const count = Math.min(1 + state.day, 4);
  for (let i = 0; i < count; i += 1) {
    const angle = state.rng() * Math.PI * 2;
    const d = floatBetween(state.rng, 620, 820);
    state.wolves.push({
      kind: KIND_WOLF,
      x: Math.max(60, Math.min(WORLD.width - 60, p.x + Math.cos(angle) * d)),
      y: Math.max(60, Math.min(WORLD.height - 60, p.y + Math.sin(angle) * d)),
      hp: WOLF.hp, biteCd: 0, dead: false, howl: floatBetween(state.rng, 0, 2),
    });
  }
  say(state, `Night ${state.day} — ${count} ${count === 1 ? 'wolf' : 'wolves'} stalk the dark.`);
}

function updateWolves(state, dt) {
  const p = state.player;
  for (const wolf of state.wolves) {
    if (wolf.dead) continue;
    wolf.biteCd = Math.max(0, wolf.biteCd - dt);
    wolf.howl = Math.max(0, wolf.howl - dt);
    const fire = nearest(state.structures.filter((s) => s.kind === 'campfire'), wolf.x, wolf.y, WOLF.fireKeepAway);
    const d = dist(wolf.x, wolf.y, p.x, p.y);
    let mx = 0;
    let my = 0;
    if (fire) {
      // Wolves circle a campfire instead of charging through its light.
      const fd = Math.max(1, dist(wolf.x, wolf.y, fire.x, fire.y));
      mx = ((wolf.x - fire.x) / fd) * 0.7;
      my = ((wolf.y - fire.y) / fd) * 0.7;
      if (d < 200) { mx += ((wolf.x - p.x) / d) * 0.4; my += ((wolf.y - p.y) / d) * 0.4; }
    } else if (d > 4) {
      mx = (p.x - wolf.x) / d;
      my = (p.y - wolf.y) / d;
    }
    const len = Math.hypot(mx, my) || 1;
    wolf.x += (mx / len) * WOLF.speed * dt;
    wolf.y += (my / len) * WOLF.speed * dt;
    wolf.x = Math.max(30, Math.min(WORLD.width - 30, wolf.x));
    wolf.y = Math.max(30, Math.min(WORLD.height - 30, wolf.y));
    if (d < WOLF.biteRange + PLAYER.radius && wolf.biteCd <= 0 && p.invuln <= 0) {
      p.hp -= WOLF.biteDamage;
      p.invuln = PLAYER.invulnerable;
      wolf.biteCd = WOLF.biteCooldown;
      const kd = Math.max(1, d);
      p.x += ((p.x - wolf.x) / kd) * 30;
      p.y += ((p.y - wolf.y) / kd) * 30;
      burst(state, p.x, p.y, '#d84a4a', 8, 130);
      say(state, 'A wolf bit you — get to the fire!');
    }
  }
  state.wolves = state.wolves.filter((w) => !w.dead);
}

/**
 * One fixed simulation step. `input` is {mx, my, action, eat, craft}
 * from input.js; `dt` is STEP. Nothing here draws or reads the DOM.
 */
export function updateWorld(state, input, dt) {
  if (state.over) return;
  state.time += dt;
  state.dayTime += dt;
  const p = state.player;
  p.swingCd = Math.max(0, p.swingCd - dt);
  p.invuln = Math.max(0, p.invuln - dt);
  p.swing = Math.max(0, p.swing - dt * 3);

  // Day rolls over at the end of the night.
  if (state.dayTime >= CYCLE) {
    state.dayTime -= CYCLE;
    state.day += 1;
    state.nightSpawned = false;
    if (state.day > NIGHTS_TO_WIN) {
      state.over = 'won';
      say(state, `You survived ${NIGHTS_TO_WIN} nights on Ember Isle.`);
      return;
    }
    say(state, `Day ${state.day} — the sun is up. Gather and rebuild.`);
  }
  const night = isNight(state);
  if (night && !state.nightSpawned) {
    state.nightSpawned = true;
    spawnWolves(state);
  }
  if (!night && state.wolves.length > 0 && state.dayTime < 4) {
    // Dawn scatters whatever wolves are left.
    state.wolves = [];
    say(state, 'Dawn breaks — the wolves melt back into the trees.');
  }

  // Weather: rain comes and goes on its own timer.
  const w = state.weather;
  w.rainTimer -= dt;
  if (w.rainTimer <= 0) {
    w.rain = w.rain > 0 ? 0 : 1;
    w.rainTimer = w.rain > 0 ? floatBetween(state.rng, 18, 30) : floatBetween(state.rng, 30, 70);
    if (w.rain > 0) say(state, 'Rain moves in — the fire still burns.');
  }

  // Movement.
  const mx = input.mx || 0;
  const my = input.my || 0;
  const len = Math.hypot(mx, my);
  p.moving = len > 0.1;
  if (p.moving) {
    p.x += (mx / len) * PLAYER.speed * dt;
    p.y += (my / len) * PLAYER.speed * dt;
    p.facing = mx < -0.1 ? -1 : mx > 0.1 ? 1 : p.facing;
  }
  pushOutOfSolids(state);

  // Gather or attack with one swing.
  if (input.action && p.swingCd <= 0) {
    p.swingCd = PLAYER.axeCooldown;
    p.swing = 1;
    const wolf = nearest(state.wolves, p.x, p.y, PLAYER.axeRange);
    if (wolf) {
      attackWolf(state, wolf);
    } else {
      const target = nearest(aliveResources(state), p.x, p.y, PLAYER.gatherRange);
      if (target) gather(state, target);
    }
  }

  // Eating and crafting are single presses, not holds.
  if (input.eat) {
    if (state.inv.berry > 0 && p.hunger < 96) {
      state.inv.berry -= 1;
      p.hunger = Math.min(PLAYER.maxHunger, p.hunger + HUNGER.berryRestore);
      p.hp = Math.min(PLAYER.maxHp, p.hp + HUNGER.berryHeal);
      state.stats.eaten += 1;
      burst(state, p.x, p.y - 14, '#d84a5a', 5, 60);
    }
  }
  if (input.craft) {
    const msg = tryCraft(state, input.craft);
    if (msg) state.craftMsg = msg;
  }

  // Bushes grow their berries back.
  for (const b of state.bushes) {
    if (b.berries < 3) {
      b.regrow -= dt;
      if (b.regrow <= 0) { b.berries = 3; b.regrow = 0; }
    }
  }

  // Hunger, cold and shelter.
  p.hunger = Math.max(0, p.hunger - HUNGER.drainPerSecond * dt * (w.rain > 0 ? 1.15 : 1));
  if (p.hunger <= 0) p.hp -= HUNGER.starvePerSecond * dt;
  if (night) {
    const warm = nearFire(state, CRAFT.campfire.warmRadius) || insideShelter(state);
    if (!warm) p.hp -= COLD.perSecond * (p.torch ? COLD.torchFactor : 1) * dt;
  }
  if (insideShelter(state)) p.hp = Math.min(PLAYER.maxHp, p.hp + CRAFT.shelter.healPerSecond * dt);

  updateWolves(state, dt);

  // Particles age out.
  for (const pt of state.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 26 * dt;
    pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);

  if (p.hp <= 0) {
    p.hp = 0;
    state.over = 'lost';
    say(state, `You did not survive night ${state.day}.`);
  }
}

/** The nearest thing the player can use right now, for the hint line. */
export function nearestUsable(state) {
  const p = state.player;
  const wolf = nearest(state.wolves, p.x, p.y, PLAYER.axeRange);
  if (wolf) return { kind: KIND_WOLF, label: 'Wolf! Click or Space to swing the axe.' };
  const target = nearest(aliveResources(state), p.x, p.y, PLAYER.gatherRange);
  if (!target) return null;
  if (target.kind === KIND_TREE) return { kind: KIND_TREE, label: 'Click or E — chop wood.' };
  if (target.kind === KIND_ROCK) return { kind: KIND_ROCK, label: 'Click or E — mine stone.' };
  return { kind: KIND_BUSH, label: 'Click or E — pick berries.' };
}

/** What the crafting buttons cost, for the HUD and the hint line. */
export function craftOptions(state) {
  const p = state.player;
  return [
    {
      key: '1', kind: 'campfire', name: 'Campfire',
      cost: `${CRAFT.campfire.wood} wood + ${CRAFT.campfire.stone} stone`,
      can: state.inv.wood >= CRAFT.campfire.wood && state.inv.stone >= CRAFT.campfire.stone,
      note: 'Light, warmth, wolves keep away',
    },
    {
      key: '2', kind: 'shelter', name: 'Shelter',
      cost: `${CRAFT.shelter.wood} wood + ${CRAFT.shelter.stone} stone`,
      can: state.inv.wood >= CRAFT.shelter.wood && state.inv.stone >= CRAFT.shelter.stone,
      note: 'Rest inside to heal',
    },
    {
      key: '3', kind: 'torch', name: 'Torch',
      cost: `${CRAFT.torch.wood} wood`,
      can: !p.torch && state.inv.wood >= CRAFT.torch.wood,
      note: p.torch ? 'Already lit' : 'Portable light, halves the cold',
    },
  ];
}
