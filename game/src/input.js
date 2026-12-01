// Keyboard and mouse state. The game reads this each frame; `pressed` and
// `clicked` are edge flags the main loop clears after one frame.

/** Wire up listeners on the canvas and return the shared input state. */
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    pressed: new Set(),
    mouse: { x: 0, y: 0, down: false, clicked: false },
  };

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    input.keys.add(event.code);
    input.pressed.add(event.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.mouse.down = false;
  });

  const trackMouse = (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
  };
  canvas.addEventListener('mousemove', trackMouse);
  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    trackMouse(event);
    input.mouse.down = true;
    input.mouse.clicked = true;
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button !== 0) return;
    input.mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return input;
}

/** True when any of the given key codes is held down. */
export function isDown(input, ...codes) {
  return codes.some((code) => input.keys.has(code));
}

/** True when the key was pressed since the last frame. */
export function wasPressed(input, code) {
  return input.pressed.has(code);
}

/** Clear the one-frame edge flags. Call once per frame, after updating. */
export function endFrame(input) {
  input.pressed.clear();
  input.mouse.clicked = false;
}
