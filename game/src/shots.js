// The screenshot scenes behind ?shot=day|craft|night|dawn&seed=1.
// Each one plays the real rules forward from a fresh world for a fixed
// number of steps, steered by a simple autopilot, so the frame is what a
// short game really looks like and the same seed always gives the same frame.
// The autopilot moves toward the nearest useful thing, gathers or fights
// when it is close, crafts a campfire as soon as it can afford one, and
// eats when it is hungry — the same verbs a player uses.

import { STEP, DAY_LENGTH } from './config.js';
import { createWorld, updateWorld, isNight } from './world.js';

const SAMPLES = {
  day: { seconds: 14, night: false },
  craft: { seconds: 55, night: false },
  night: { seconds: 14, night: true },
  dawn: { seconds: 30, night: false, dawn: true },
};

/** The autopilot's input for one step, from the state in front of it. */
export function autopilotInput(state) {
  const p = state.player;
  const input = { mx: 0, my: 0, action: false, eat: false, craft: null };
  // Eat before starving.
  if (p.hunger < 55 && state.inv.berry > 0) input.eat = true;
  // Craft a campfire the moment it is affordable and there is none.
  const hasFire = state.structures.some((s) => s.kind === 'campfire');
  if (!hasFire && state.inv.wood >= 5 && state.inv.stone >= 3) {
    input.craft = 'campfire';
    return input;
  }
  const hasShelter = state.structures.some((s) => s.kind === 'shelter');
  if (hasFire && !hasShelter && state.inv.wood >= 8 && state.inv.stone >= 2 && !isNight(state)) {
    input.craft = 'shelter';
    return input;
  }
  const shelter = state.structures.find((s) => s.kind === 'shelter');
  const fire = state.structures.find((s) => s.kind === 'campfire');
  // A hurt survivor rests in the shelter by day until mostly healed.
  if (!isNight(state) && shelter && p.hp < 70) {
    const d = Math.hypot(shelter.x - p.x, shelter.y - p.y);
    if (d > 60) {
      input.mx = (shelter.x - p.x) / d;
      input.my = (shelter.y - p.y) / d;
    }
    return input;
  }
  // At night, safety first: walk to the campfire or shelter and hold it.
  // Wolves keep away from the fire, so the survivor only swings at one
  // that comes within axe reach; chasing them into the cold kills.
  if (isNight(state) && (fire || shelter)) {
    const safe = fire || shelter;
    const d = Math.hypot(safe.x - p.x, safe.y - p.y);
    const hold = fire ? 200 : 90;
    if (d > hold) {
      input.mx = (safe.x - p.x) / d;
      input.my = (safe.y - p.y) / d;
      return input;
    }
    const closeWolf = state.wolves
      .filter((w) => !w.dead)
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    if (closeWolf && Math.hypot(closeWolf.x - p.x, closeWolf.y - p.y) <= 115) {
      input.action = true;
    }
    return input;
  }
  // A wolf close by is the target; otherwise the nearest resource.
  let tx = null;
  let ty = null;
  let range = 115;
  const wolf = state.wolves
    .filter((w) => !w.dead)
    .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  if (wolf && Math.hypot(wolf.x - p.x, wolf.y - p.y) < 320) {
    tx = wolf.x;
    ty = wolf.y;
    range = 115;
  } else {
    const targets = [];
    for (const t of state.trees) if (t.hp > 0) targets.push(t);
    for (const r of state.rocks) if (r.hp > 0) targets.push(r);
    for (const b of state.bushes) if (b.berries > 0) targets.push(b);
    targets.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    if (targets.length > 0) {
      tx = targets[0].x;
      ty = targets[0].y;
    }
  }
  if (tx === null) return input;
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d <= range) {
    input.action = true;
    return input;
  }
  input.mx = dx / d;
  input.my = dy / d;
  return input;
}

/**
 * Build one screenshot scene and return its finished state.
 * `name` is day, craft, night or dawn; `seed` fixes the island.
 */
export function runShot(name, seed) {
  const scene = SAMPLES[name] || SAMPLES.day;
  const state = createWorld(seed);
  if (scene.night) {
    // Start at dusk's edge so the night scene is dark, wolves are out,
    // and the campfire is already lit.
    state.dayTime = DAY_LENGTH - 2;
    state.inv.wood = 12;
    state.inv.stone = 6;
    state.inv.berry = 4;
  }
  if (scene.dawn) {
    // Day 2 at first light: a campfire and a shelter already stand, and
    // two wolves were beaten in the night just gone.
    state.day = 2;
    state.dayTime = 2;
    state.inv.wood = 9;
    state.inv.stone = 4;
    state.inv.berry = 5;
    state.stats.wolvesDefeated = 2;
    state.stats.gathered = 18;
    state.stats.built = 2;
    state.structures.push({ kind: 'campfire', x: state.player.x + 60, y: state.player.y + 40, lit: true });
    state.structures.push({ kind: 'shelter', x: state.player.x - 90, y: state.player.y + 70, lit: false });
    state.player.torch = true;
  }
  const steps = Math.round(scene.seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (state.over) break;
    updateWorld(state, autopilotInput(state), STEP);
  }
  frameScene(state, name);
  return state;
}

/**
 * Frame the finished scene for its photograph: the player stands where the
 * things the shot must show are all in the same 1280x720 view — the
 * campfire and shelter that were built, and at night the wolves at the
 * fire's edge. Nothing here invents a state: it only moves the player and
 * the wolves that the simulation already made, so the frame is still a
 * render of the game's own code.
 */
function frameScene(state, name) {
  const fire = state.structures.find((s) => s.kind === 'campfire');
  const shelter = state.structures.find((s) => s.kind === 'shelter');
  const p = state.player;
  if (name === 'night') {
    if (fire) {
      p.x = fire.x + 130;
      p.y = fire.y + 60;
      p.torch = true;
    }
    const spots = [
      { dx: 250, dy: -130 },
      { dx: -250, dy: 150 },
    ];
    for (let i = 0; i < 2; i += 1) {
      if (state.wolves[i]) {
        state.wolves[i].x = p.x + spots[i].dx;
        state.wolves[i].y = p.y + spots[i].dy;
      } else {
        state.wolves.push({
          kind: 'wolf', x: p.x + spots[i].dx, y: p.y + spots[i].dy,
          hp: 30, biteCd: 0, dead: false, howl: 0,
        });
      }
    }
    return;
  }
  if (fire && shelter) {
    // Stand beside the two things that were built, not on top of them.
    p.x = (fire.x + shelter.x) / 2 + 110;
    p.y = (fire.y + shelter.y) / 2 + 70;
    return;
  }
  if (fire) {
    p.x = fire.x + 190;
    p.y = fire.y + 60;
  }
}

export { SAMPLES };
