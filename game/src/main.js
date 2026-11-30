// Ember Isle: the game loop, the screens, and the wiring between the
// canvas, the input and the world. The loop runs the simulation on a fixed
// 60 Hz step whatever the display rate, so play feels the same on any
// machine and a screenshot scene replays exactly.

import { VIEW, STEP } from './config.js';
import { createWorld, updateWorld } from './world.js';
import { createInput, attachInput, moveVector, consumePress, endFrame } from './input.js';
import { render, hudButtons, SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER } from './render.js';
import { runShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const input = createInput();
attachInput(input, canvas);
const statusEl = document.getElementById('status');

function setStatus(text) {
  if (statusEl) statusEl.textContent = text;
}

function pointInButton(x, y, button) {
  return x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h;
}

/** One frame of live play: read the input, step the world, draw it. */
function liveFrame(state, screen, acc, now) {
  let nextScreen = screen;
  const move = moveVector(input);
  const frameInput = {
    mx: move.mx,
    my: move.my,
    action: false,
    eat: false,
    craft: null,
  };
  if (screen === SCREEN_PLAY) {
    if (input.mouse.clicked) {
      const clicked = hudButtons().find((b) => pointInButton(input.mouse.clickX, input.mouse.clickY, b));
      if (clicked) {
        if (clicked.kind === 'eat') frameInput.eat = true;
        else frameInput.craft = clicked.kind;
      } else {
        frameInput.action = true;
      }
    }
    if (consumePress(input, 'e') || consumePress(input, 'E')) frameInput.action = true;
    if (consumePress(input, ' ')) frameInput.action = true;
    if (consumePress(input, 'q')) frameInput.eat = true;
    if (consumePress(input, '1')) frameInput.craft = 'campfire';
    if (consumePress(input, '2')) frameInput.craft = 'shelter';
    if (consumePress(input, '3')) frameInput.craft = 'torch';
    if (consumePress(input, 'p') || consumePress(input, 'Escape')) {
      nextScreen = 'paused';
    }
  }
  if (screen === SCREEN_TITLE && (input.mouse.clicked || consumePress(input, 'Enter'))) {
    nextScreen = SCREEN_PLAY;
  }
  if (screen === 'paused' && (consumePress(input, 'p') || consumePress(input, 'Escape') || input.mouse.clicked)) {
    nextScreen = SCREEN_PLAY;
  }
  if (screen === SCREEN_OVER && consumePress(input, 'r')) {
    return { state: createWorld(20261130), screen: SCREEN_PLAY, acc: 0 };
  }
  if (nextScreen === SCREEN_PLAY) {
    let a = acc + Math.min(0.1, now);
    while (a >= STEP) {
      updateWorld(state, frameInput, STEP);
      frameInput.action = false;
      frameInput.eat = false;
      frameInput.craft = null;
      a -= STEP;
      if (state.over) {
        nextScreen = SCREEN_OVER;
        setStatus(state.over === 'won' ? 'You survived five nights.' : 'You did not survive.');
        break;
      }
    }
    acc = a;
  }
  render(ctx, state, nextScreen === 'paused' ? SCREEN_PLAY : nextScreen);
  if (nextScreen === 'paused') {
    ctx.fillStyle = 'rgba(10, 16, 12, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#f2ead8';
    ctx.font = 'bold 36px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Paused — press P to carry on', VIEW.width / 2, VIEW.height / 2);
  }
  endFrame(input);
  return { state, screen: nextScreen, acc };
}

// A screenshot scene: ?shot=day|craft|night|dawn&seed=1 renders one fixed
// frame from the real simulation and then stops, so the picture a maker
// takes is the game itself, not a mock-up.
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  const seed = Number(params.get('seed') || '1');
  const state = runShot(shot, seed);
  render(ctx, state, SCREEN_PLAY);
  setStatus(`Ember Isle screenshot scene: ${shot}.`);
  window.__shotReady = true;
} else {
  let state = createWorld(20261130);
  let screen = SCREEN_TITLE;
  let acc = 0;
  let last = performance.now();
  setStatus('Ember Isle: a survival game. Press Enter to play.');
  const tick = (now) => {
    const dt = (now - last) / 1000;
    last = now;
    const result = liveFrame(state, screen, acc, dt);
    state = result.state;
    screen = result.screen;
    acc = result.acc;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
