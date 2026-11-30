// Everything the player sees: the island, its day and night light, and the
// HUD. Drawing only reads the world state; it never changes a rule, and its
// flicker and rain come from the simulation clock, so the same state always
// draws the same frame.

import { VIEW, WORLD, DAY_LENGTH, CYCLE, NIGHTS_TO_WIN, PLAYER, CRAFT } from './config.js';
import { isNight, daylight, nearestUsable, craftOptions } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const PALETTE = {
  grassDay: '#7fae5a', grassNight: '#2c4636', grassDusk: '#8a7a4e',
  dirt: '#a98d64', water: '#4f8fb5', waterNight: '#274b63',
  pine: '#2e6b3a', pineDark: '#245430', trunk: '#6b4a2b',
  rock: '#8d8d94', rockDark: '#6f6f76', berry: '#d84a5a', bush: '#3f7a34',
  player: '#e8b64c', playerCoat: '#b3543a', wolf: '#9a938a', wolfDark: '#6a645c',
  fireCore: '#ffd34d', fireMid: '#ff8c2e', fireEdge: '#e5532e',
  hudPanel: 'rgba(20, 26, 22, 0.78)', hudText: '#f2ead8', hudMuted: '#c9bd9f',
  barHp: '#d84a4a', barHunger: '#e8a13c', barBack: 'rgba(0, 0, 0, 0.55)',
};

/** A stable visual-only hash, so rain and embers never touch the game rng. */
function hash01(i, t) {
  const s = Math.sin(i * 127.1 + t * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mixColor(c1, c2, t) {
  const p = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const a = p(c1);
  const b = p(c2);
  return `rgb(${Math.round(lerp(a[0], b[0], t))}, ${Math.round(lerp(a[1], b[1], t))}, ${Math.round(lerp(a[2], b[2], t))})`;
}

/** Where the camera looks: the player, clamped inside the island. */
export function cameraFor(state) {
  return {
    x: Math.max(0, Math.min(WORLD.width - VIEW.width, state.player.x - VIEW.width / 2)),
    y: Math.max(0, Math.min(WORLD.height - VIEW.height, state.player.y - VIEW.height / 2)),
  };
}

/** The HUD's clickable buttons in view coordinates, shared with main.js. */
export function hudButtons() {
  const buttons = [];
  const w = 172;
  const h = 52;
  const gap = 10;
  const total = w * 3 + gap * 2;
  const x0 = (VIEW.width - total) / 2;
  const y0 = VIEW.height - 66;
  const kinds = ['campfire', 'shelter', 'torch'];
  for (let i = 0; i < 3; i += 1) {
    buttons.push({ kind: kinds[i], x: x0 + i * (w + gap), y: y0, w, h });
  }
  buttons.push({ kind: 'eat', x: VIEW.width - 138, y: VIEW.height - 66, w: 122, h: 52 });
  return buttons;
}

let darkCanvas = null;

function drawGround(ctx, state, cam) {
  const night = isNight(state);
  const dusk = !night && state.dayTime > DAY_LENGTH - 18;
  let grass = PALETTE.grassDay;
  if (night) grass = PALETTE.grassNight;
  else if (dusk) grass = PALETTE.grassDusk;
  ctx.fillStyle = grass;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Soft grass tufts, placed by the same hash so they never move.
  for (let i = 0; i < 60; i += 1) {
    const x = hash01(i, 3) * WORLD.width - cam.x;
    const y = hash01(i, 7) * WORLD.height - cam.y;
    if (x < -40 || x > VIEW.width + 40 || y < -40 || y > VIEW.height + 40) continue;
    ctx.fillStyle = hash01(i, 11) < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,220,0.04)';
    ctx.beginPath();
    ctx.ellipse(x, y, 14 + hash01(i, 13) * 22, 8 + hash01(i, 17) * 12, hash01(i, 19) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // The pond, north-west.
  const pond = state.pond;
  ctx.fillStyle = night ? PALETTE.waterNight : PALETTE.water;
  ctx.beginPath();
  ctx.ellipse(pond.x - cam.x, pond.y - cam.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(pond.x - cam.x, pond.y - cam.y, pond.rx - 12, pond.ry - 10, 0, 0.3, 2.2);
  ctx.stroke();
  // The flower meadow, south-east.
  for (let i = 0; i < 26; i += 1) {
    const x = state.meadow.x + (hash01(i, 23) - 0.5) * state.meadow.rx * 2 - cam.x;
    const y = state.meadow.y + (hash01(i, 29) - 0.5) * state.meadow.ry * 2 - cam.y;
    if (x < 0 || x > VIEW.width || y < 0 || y > VIEW.height) continue;
    ctx.fillStyle = ['#e8a13c', '#d84a7a', '#f2ead8'][i % 3];
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTree(ctx, t, cam) {
  const x = t.x - cam.x;
  const y = t.y - cam.y;
  const s = t.size;
  ctx.fillStyle = PALETTE.trunk;
  ctx.fillRect(x - 5 * s, y - 6 * s, 10 * s, 22 * s);
  ctx.fillStyle = t.pine ? PALETTE.pine : '#4a7a2e';
  for (let i = 0; i < 3; i += 1) {
    const w = (46 - i * 12) * s;
    const ty = y - 14 * s - i * 20 * s;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, ty + 18 * s);
    ctx.lineTo(x, ty - 16 * s);
    ctx.lineTo(x + w / 2, ty + 18 * s);
    ctx.closePath();
    ctx.fill();
  }
  if (t.hp < t.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - 18, y - 78 * s, 36, 5);
    ctx.fillStyle = '#ffd34d';
    ctx.fillRect(x - 18, y - 78 * s, 36 * (t.hp / t.maxHp), 5);
  }
}

function drawRock(ctx, r, cam) {
  const x = r.x - cam.x;
  const y = r.y - cam.y;
  ctx.fillStyle = PALETTE.rockDark;
  ctx.beginPath();
  ctx.moveTo(x - 30 * r.size, y + 12 * r.size);
  ctx.lineTo(x - 18 * r.size, y - 20 * r.size);
  ctx.lineTo(x + 8 * r.size, y - 26 * r.size);
  ctx.lineTo(x + 30 * r.size, y + 4 * r.size);
  ctx.lineTo(x + 14 * r.size, y + 16 * r.size);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.rock;
  ctx.beginPath();
  ctx.moveTo(x - 22 * r.size, y + 6 * r.size);
  ctx.lineTo(x - 12 * r.size, y - 16 * r.size);
  ctx.lineTo(x + 8 * r.size, y - 20 * r.size);
  ctx.lineTo(x + 20 * r.size, y + 2 * r.size);
  ctx.closePath();
  ctx.fill();
  if (r.hp < r.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - 18, y - 34 * r.size, 36, 5);
    ctx.fillStyle = '#ffd34d';
    ctx.fillRect(x - 18, y - 34 * r.size, 36 * (r.hp / r.maxHp), 5);
  }
}

function drawBush(ctx, b, cam) {
  const x = b.x - cam.x;
  const y = b.y - cam.y;
  ctx.fillStyle = PALETTE.bush;
  ctx.beginPath();
  ctx.arc(x - 12 * b.size, y, 14 * b.size, 0, Math.PI * 2);
  ctx.arc(x + 12 * b.size, y, 14 * b.size, 0, Math.PI * 2);
  ctx.arc(x, y - 10 * b.size, 16 * b.size, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < b.berries; i += 1) {
    const bx = x + (i - 1) * 12 * b.size;
    const by = y - 6 * b.size + (i % 2) * 8;
    ctx.fillStyle = PALETTE.berry;
    ctx.beginPath();
    ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStructure(ctx, s, state, cam) {
  const x = s.x - cam.x;
  const y = s.y - cam.y;
  const flick = Math.sin(state.time * 9 + s.x) * 0.5 + 0.5;
  if (s.kind === 'campfire') {
    ctx.fillStyle = '#6f6f76';
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 26, y + Math.sin(a) * 12, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#3a2c1c';
    ctx.fillRect(x - 16, y - 4, 32, 8);
    const h = 30 + flick * 12;
    ctx.fillStyle = PALETTE.fireEdge;
    ctx.beginPath();
    ctx.moveTo(x - 14, y);
    ctx.quadraticCurveTo(x - 8, y - h, x, y - h - 8);
    ctx.quadraticCurveTo(x + 8, y - h, x + 14, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.fireMid;
    ctx.beginPath();
    ctx.moveTo(x - 8, y);
    ctx.quadraticCurveTo(x - 4, y - h * 0.6, x, y - h * 0.7);
    ctx.quadraticCurveTo(x + 4, y - h * 0.6, x + 8, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.fireCore;
    ctx.beginPath();
    ctx.arc(x, y - 8, 6 + flick * 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#c9a06a';
    ctx.beginPath();
    ctx.moveTo(x - 52, y + 18);
    ctx.lineTo(x, y - 42);
    ctx.lineTo(x + 52, y + 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a6b3f';
    ctx.beginPath();
    ctx.moveTo(x - 20, y + 18);
    ctx.lineTo(x, y - 18);
    ctx.lineTo(x + 20, y + 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5a4026';
    ctx.fillRect(x - 2, y - 34, 4, 52);
  }
}

function drawWolf(ctx, w, state, cam) {
  const x = w.x - cam.x;
  const y = w.y - cam.y;
  const bob = Math.sin(state.time * 8 + w.x) * 2;
  if (isNight(state)) {
    // A pool of moonlight under each wolf, so the threat reads in the dark.
    const g = ctx.createRadialGradient(x, y, 4, x, y, 46);
    g.addColorStop(0, 'rgba(170, 195, 235, 0.30)');
    g.addColorStop(1, 'rgba(170, 195, 235, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 46, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.wolfDark;
  ctx.beginPath();
  ctx.ellipse(x, y + 8, 26, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.wolf;
  ctx.beginPath();
  ctx.ellipse(x, y + bob, 24, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  const dir = state.player.x >= w.x ? 1 : -1;
  ctx.beginPath();
  ctx.arc(x + dir * 22, y - 8 + bob, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.wolfDark;
  ctx.beginPath();
  ctx.moveTo(x + dir * 16, y - 16 + bob);
  ctx.lineTo(x + dir * 20, y - 28 + bob);
  ctx.lineTo(x + dir * 26, y - 16 + bob);
  ctx.closePath();
  ctx.fill();
  // Eyes that glow in the dark, so the threat reads at night.
  ctx.fillStyle = 'rgba(255, 90, 74, 0.35)';
  ctx.beginPath();
  ctx.arc(x + dir * 26, y - 9 + bob, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff5a4a';
  ctx.beginPath();
  ctx.arc(x + dir * 26, y - 9 + bob, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a3630';
  ctx.fillRect(x + dir * 30, y - 4 + bob, 8, 5);
  if (w.hp < 30) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 18, y - 34, 36, 5);
    ctx.fillStyle = '#ff5a4a';
    ctx.fillRect(x - 18, y - 34, 36 * (w.hp / 30), 5);
  }
}

function drawPlayer(ctx, state, cam) {
  const p = state.player;
  const x = p.x - cam.x;
  const y = p.y - cam.y;
  const blink = p.invuln > 0 && Math.floor(state.time * 12) % 2 === 0;
  if (blink) ctx.globalAlpha = 0.45;
  const walk = p.moving ? Math.sin(state.time * 12) * 4 : 0;
  ctx.fillStyle = '#3a2c1c';
  ctx.beginPath();
  ctx.ellipse(x, y + 20, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs.
  ctx.strokeStyle = '#4a3421';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x - 6, y + 6);
  ctx.lineTo(x - 6 + walk, y + 18);
  ctx.moveTo(x + 6, y + 6);
  ctx.lineTo(x + 6 - walk, y + 18);
  ctx.stroke();
  // Coat and hood.
  ctx.fillStyle = PALETTE.playerCoat;
  ctx.beginPath();
  ctx.moveTo(x - 13, y + 10);
  ctx.quadraticCurveTo(x - 15, y - 12, x, y - 16);
  ctx.quadraticCurveTo(x + 15, y - 12, x + 13, y + 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e8c98a';
  ctx.beginPath();
  ctx.arc(x, y - 16, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.playerCoat;
  ctx.beginPath();
  ctx.arc(x, y - 18, 11, Math.PI, 0);
  ctx.fill();
  // The axe, raised while swinging.
  const swing = p.swing > 0 ? (1 - p.swing) * -1.6 : -0.5;
  const ax = x + p.facing * 16;
  const ay = y - 2;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(p.facing * swing);
  ctx.strokeStyle = '#6b4a2b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(p.facing * 16, -14);
  ctx.stroke();
  ctx.fillStyle = '#c8ccd4';
  ctx.beginPath();
  ctx.moveTo(p.facing * 16, -20);
  ctx.lineTo(p.facing * 26, -12);
  ctx.lineTo(p.facing * 16, -6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  if (p.torch) {
    ctx.fillStyle = '#ffd34d';
    ctx.beginPath();
    ctx.arc(x - p.facing * 20, y - 10, 5 + Math.sin(state.time * 10) * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawNight(ctx, state, cam) {
  if (!darkCanvas) {
    darkCanvas = document.createElement('canvas');
    darkCanvas.width = VIEW.width;
    darkCanvas.height = VIEW.height;
  }
  const dctx = darkCanvas.getContext('2d');
  dctx.clearRect(0, 0, VIEW.width, VIEW.height);
  const night = isNight(state);
  const alpha = night ? 0.68 : 0;
  if (alpha <= 0) return;
  dctx.fillStyle = `rgba(8, 14, 38, ${alpha})`;
  dctx.fillRect(0, 0, VIEW.width, VIEW.height);
  dctx.globalCompositeOperation = 'destination-out';
  const hole = (wx, wy, r, strength) => {
    const g = dctx.createRadialGradient(wx - cam.x, wy - cam.y, 10, wx - cam.x, wy - cam.y, r);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = g;
    dctx.beginPath();
    dctx.arc(wx - cam.x, wy - cam.y, r, 0, Math.PI * 2);
    dctx.fill();
  };
  hole(state.player.x, state.player.y, state.player.torch ? 210 : 120, 0.85);
  for (const s of state.structures) {
    if (s.kind === 'campfire') hole(s.x, s.y, CRAFT.campfire.lightRadius + 40, 0.95);
  }
  dctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(darkCanvas, 0, 0);
}

function drawWeather(ctx, state) {
  if (state.weather.rain > 0) {
    ctx.strokeStyle = 'rgba(180, 200, 230, 0.28)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 38; i += 1) {
      const x = hash01(i, 41) * VIEW.width;
      const y = (hash01(i, 43) * VIEW.height + state.time * 420) % VIEW.height;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 4, y + 11);
      ctx.stroke();
    }
  }
  if (isNight(state)) {
    ctx.fillStyle = 'rgba(255, 255, 150, 0.8)';
    for (let i = 0; i < 24; i += 1) {
      const x = (hash01(i, 47) * VIEW.width + Math.sin(state.time * 0.4 + i) * 22 + VIEW.width) % VIEW.width;
      const y = (hash01(i, 53) * VIEW.height + Math.cos(state.time * 0.3 + i) * 14 + VIEW.height) % VIEW.height;
      ctx.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(state.time * 1.4 + i));
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function bar(ctx, x, y, w, h, frac, color, label, value) {
  ctx.fillStyle = PALETTE.barBack;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x + 2, y + 2, (w - 4) * Math.max(0, Math.min(1, frac)), h - 4);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 12px ' + "'system-ui', sans-serif";
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${label} ${value}`, x + 8, y + h / 2 + 0.5);
}

function drawHud(ctx, state) {
  const p = state.player;
  const night = isNight(state);
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.fillRect(12, 12, 330, 86);
  bar(ctx, 24, 22, 220, 18, p.hp / 100, PALETTE.barHp, 'HP', Math.ceil(p.hp));
  bar(ctx, 24, 46, 220, 18, p.hunger / 100, PALETTE.barHunger, 'Hunger', Math.ceil(p.hunger));
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = '12px ' + "'system-ui', sans-serif";
  ctx.textAlign = 'left';
  ctx.fillText(`Day ${state.day} of ${NIGHTS_TO_WIN + 1}  •  ${night ? 'Night — stay near fire' : 'Daylight — gather now'}`, 24, 82);
  // The day/night dial, top right.
  const cx = VIEW.width - 52;
  const cy = 52;
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.beginPath();
  ctx.arc(cx, cy, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f2ead8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 30, 0, Math.PI * 2);
  ctx.stroke();
  const frac = state.dayTime / CYCLE;
  const ang = -Math.PI / 2 + frac * Math.PI * 2;
  ctx.fillStyle = night ? '#f2ead8' : '#ffd34d';
  ctx.beginPath();
  ctx.arc(cx + Math.cos(ang) * 22, cy + Math.sin(ang) * 22, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 12px ' + "'system-ui', sans-serif";
  ctx.textAlign = 'center';
  ctx.fillText(night ? 'NIGHT' : 'DAY', cx, cy + 52);
  // Objective, top centre.
  ctx.fillStyle = PALETTE.hudPanel;
  const obj = state.over === 'won'
    ? `You survived ${NIGHTS_TO_WIN} nights!`
    : state.over === 'lost'
      ? 'The island got the better of you.'
      : night
        ? `Survive the night — ${state.wolves.length} ${state.wolves.length === 1 ? 'wolf' : 'wolves'} out there`
        : `Survive ${NIGHTS_TO_WIN} nights — gather, build, eat`;
  ctx.font = 'bold 14px ' + "'system-ui', sans-serif";
  const ow = ctx.measureText(obj).width + 28;
  ctx.fillRect((VIEW.width - ow) / 2, 12, ow, 30);
  ctx.fillStyle = PALETTE.hudText;
  ctx.textAlign = 'center';
  ctx.fillText(obj, VIEW.width / 2, 28);
  // Inventory, bottom left.
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.fillRect(12, VIEW.height - 66, 250, 52);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 14px ' + "'system-ui', sans-serif";
  ctx.textAlign = 'left';
  ctx.fillText(`Wood ${state.inv.wood}   Stone ${state.inv.stone}   Berry ${state.inv.berry}`, 24, VIEW.height - 40);
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = '12px ' + "'system-ui', sans-serif";
  ctx.fillText(`Built ${state.stats.built}  •  Wolves beaten ${state.stats.wolvesDefeated}`, 24, VIEW.height - 20);
  // Craft buttons, bottom centre, with their costs.
  const options = craftOptions(state);
  for (const btn of hudButtons().filter((b) => b.kind !== 'eat')) {
    const opt = options.find((o) => o.kind === btn.kind);
    const afford = opt.can;
    ctx.fillStyle = afford ? 'rgba(232, 182, 76, 0.92)' : PALETTE.hudPanel;
    ctx.fillRect(btn.x, btn.y, btn.w, btn.h);
    ctx.fillStyle = afford ? '#241a08' : PALETTE.hudText;
    ctx.font = 'bold 13px ' + "'system-ui', sans-serif";
    ctx.textAlign = 'center';
    ctx.fillText(`${opt.key}  ${opt.name}`, btn.x + btn.w / 2, btn.y + 18);
    ctx.font = '11px ' + "'system-ui', sans-serif";
    ctx.fillText(opt.cost, btn.x + btn.w / 2, btn.y + 36);
  }
  // Eat button, bottom right.
  const eatBtn = hudButtons().find((b) => b.kind === 'eat');
  const canEat = state.inv.berry > 0 && p.hunger < 96;
  ctx.fillStyle = canEat ? 'rgba(216, 74, 90, 0.92)' : PALETTE.hudPanel;
  ctx.fillRect(eatBtn.x, eatBtn.y, eatBtn.w, eatBtn.h);
  ctx.fillStyle = canEat ? '#fff' : PALETTE.hudText;
  ctx.font = 'bold 13px ' + "'system-ui', sans-serif";
  ctx.textAlign = 'center';
  ctx.fillText('Q  Eat berry', eatBtn.x + eatBtn.w / 2, eatBtn.y + 18);
  ctx.font = '11px ' + "'system-ui', sans-serif";
  ctx.fillText(canEat ? 'Restores hunger' : 'No berries / full', eatBtn.x + eatBtn.w / 2, eatBtn.y + 36);
  // Hint line and the latest log, above the buttons.
  const usable = nearestUsable(state);
  if (usable && !state.over) {
    ctx.fillStyle = 'rgba(20, 26, 22, 0.7)';
    ctx.font = '13px ' + "'system-ui', sans-serif";
    const tw = ctx.measureText(usable.label).width + 24;
    ctx.fillRect((VIEW.width - tw) / 2, VIEW.height - 100, tw, 26);
    ctx.fillStyle = PALETTE.hudText;
    ctx.textAlign = 'center';
    ctx.fillText(usable.label, VIEW.width / 2, VIEW.height - 82);
  }
  if (state.log.length > 0) {
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = '12px ' + "'system-ui', sans-serif";
    ctx.textAlign = 'left';
    ctx.fillText(state.log[state.log.length - 1], 24, VIEW.height - 78);
  }
  if (state.craftMsg) {
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 13px ' + "'system-ui', sans-serif";
    ctx.textAlign = 'center';
    ctx.fillText(state.craftMsg, VIEW.width / 2, 56);
  }
  // Cold warning at night.
  if (night && !state.over) {
    const nearFire = state.structures.some(
      (s) => s.kind === 'campfire' && Math.hypot(state.player.x - s.x, state.player.y - s.y) < 280,
    );
    const sheltered = state.structures.some(
      (s) => s.kind === 'shelter' && Math.hypot(state.player.x - s.x, state.player.y - s.y) < 110,
    );
    if (!nearFire && !sheltered) {
      ctx.fillStyle = '#8fc7e8';
      ctx.font = 'bold 15px ' + "'system-ui', sans-serif";
      ctx.textAlign = 'center';
      ctx.fillText('FREEZING — reach the campfire, a shelter, or light a torch', VIEW.width / 2, 84);
    }
  }
}

function overlay(ctx, title, lines, button) {
  ctx.fillStyle = 'rgba(10, 16, 12, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 44px ' + "'system-ui', sans-serif";
  ctx.textAlign = 'center';
  ctx.fillText(title, VIEW.width / 2, 190);
  ctx.font = '16px ' + "'system-ui', sans-serif";
  let y = 240;
  for (const line of lines) {
    ctx.fillText(line, VIEW.width / 2, y);
    y += 28;
  }
  if (button) {
    ctx.fillStyle = '#e8b64c';
    ctx.fillRect(VIEW.width / 2 - 130, y + 16, 260, 48);
    ctx.fillStyle = '#241a08';
    ctx.font = 'bold 17px ' + "'system-ui', sans-serif";
    ctx.fillText(button, VIEW.width / 2, y + 46);
  }
}

/** Draw one frame of a world state on the canvas context. */
export function render(ctx, state, screen) {
  const cam = cameraFor(state);
  drawGround(ctx, state, cam);
  const inView = (x, y) => x - cam.x > -80 && x - cam.x < VIEW.width + 80 && y - cam.y > -80 && y - cam.y < VIEW.height + 80;
  for (const b of state.bushes) if (inView(b.x, b.y)) drawBush(ctx, b, cam);
  for (const s of state.structures) if (inView(s.x, s.y)) drawStructure(ctx, s, state, cam);
  for (const t of state.trees) if (t.hp > 0 && inView(t.x, t.y)) drawTree(ctx, t, cam);
  for (const r of state.rocks) if (r.hp > 0 && inView(r.x, r.y)) drawRock(ctx, r, cam);
  for (const w of state.wolves) if (inView(w.x, w.y)) drawWolf(ctx, w, state, cam);
  drawPlayer(ctx, state, cam);
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x - cam.x, pt.y - cam.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawNight(ctx, state, cam);
  drawWeather(ctx, state);
  if (screen === SCREEN_PLAY || screen === SCREEN_OVER) drawHud(ctx, state);
  if (screen === SCREEN_TITLE) {
    overlay(ctx, 'EMBER ISLE', [
      'A survival game on a wild island. Gather wood, stone and berries by day.',
      'Build a campfire, a shelter and a torch — then survive 5 nights of wolves and cold.',
      'Move: WASD or arrows  •  Gather / fight: click or E  •  Eat a berry: Q',
      'Craft: 1 campfire, 2 shelter, 3 torch  •  Pause: P',
      'No music, no sound — just you, the island, and the dark.',
    ], 'Click or press Enter to play');
  }
  if (screen === SCREEN_OVER && state.over === 'won') {
    overlay(ctx, 'YOU SURVIVED', [
      `Five nights on Ember Isle — ${state.stats.gathered} things gathered,`,
      `${state.stats.built} things built, ${state.stats.wolvesDefeated} wolves beaten.`,
      'The dawn of day 6 is yours.',
    ], 'Press R to play again');
  }
  if (screen === SCREEN_OVER && state.over === 'lost') {
    overlay(ctx, 'THE ISLAND WINS', [
      `You fell on day ${state.day}. ${state.stats.gathered} things gathered,`,
      `${state.stats.built} things built, ${state.stats.wolvesDefeated} wolves beaten.`,
      'Gather more, build a fire earlier, eat before you starve.',
    ], 'Press R to try again');
  }
}

export { daylight };
