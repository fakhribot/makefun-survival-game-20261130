// Keyboard and mouse, turned into one small input object per frame.
// The world never reads keys itself; main.js asks this module for the
// frame's input and hands it to updateWorld, so the same code drives both
// live play and the scripted screenshot scenes.

export function createInput() {
  return {
    keys: new Set(),
    mouse: { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 },
    // One-frame presses, consumed by main.js after each update.
    pressed: new Set(),
  };
}

export function attachInput(input, canvas) {
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (!event.repeat) input.pressed.add(key);
    input.keys.add(key);
  });
  window.addEventListener('keyup', (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    input.keys.delete(key);
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    input.mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.clicked = true;
    input.mouse.clickX = (event.clientX - rect.left) * (canvas.width / rect.width);
    input.mouse.clickY = (event.clientY - rect.top) * (canvas.height / rect.height);
    event.preventDefault();
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });
}

/** Movement from WASD or the arrow keys, as a unit-ish vector. */
export function moveVector(input) {
  const k = input.keys;
  let mx = 0;
  let my = 0;
  if (k.has('a') || k.has('ArrowLeft')) mx -= 1;
  if (k.has('d') || k.has('ArrowRight')) mx += 1;
  if (k.has('w') || k.has('ArrowUp')) my -= 1;
  if (k.has('s') || k.has('ArrowDown')) my += 1;
  return { mx, my };
}

/** Take one pressed key out of the press set, if it was pressed. */
export function consumePress(input, key) {
  if (input.pressed.has(key)) {
    input.pressed.delete(key);
    return true;
  }
  return false;
}

/** Clear the one-frame presses after the frame has used them. */
export function endFrame(input) {
  input.pressed.clear();
  input.mouse.clicked = false;
}
