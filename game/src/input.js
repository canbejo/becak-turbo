// Keyboard + mouse/touch input, translated into plain command objects.
// The simulation only ever sees {steer, accel, brake, turbo, useItem}.

export function createInput(canvas) {
  const keys = new Set();
  const touch = { steer: 0, accel: false, turbo: false, item: false };
  let itemQueued = false;
  const pressed = new Set();

  window.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
    if (e.code === 'Space' && !e.repeat) itemQueued = true;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  // Touch / mouse: left third steers left, right third steers right,
  // middle holds accelerate; two-finger touch burns turbo, quick tap item.
  const pointers = new Map();
  canvas.addEventListener('pointerdown', (e) => {
    pointers.set(e.pointerId, { x: e.clientX, t: performance.now() });
    updateTouch();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (pointers.has(e.pointerId)) {
      pointers.get(e.pointerId).x = e.clientX;
      updateTouch();
    }
  });
  const release = (e) => {
    const p = pointers.get(e.pointerId);
    if (p && performance.now() - p.t < 220 && pointers.size === 1) itemQueued = true;
    pointers.delete(e.pointerId);
    updateTouch();
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  function updateTouch() {
    touch.steer = 0;
    touch.accel = pointers.size > 0;
    touch.turbo = pointers.size >= 2;
    for (const p of pointers.values()) {
      const frac = p.x / window.innerWidth;
      if (frac < 0.38) touch.steer = -1;
      else if (frac > 0.62) touch.steer = 1;
    }
  }

  return {
    read() {
      let steer = touch.steer;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) steer = -1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) steer = 1;
      const input = {
        steer,
        accel: keys.has('ArrowUp') || keys.has('KeyW') || touch.accel,
        brake: keys.has('ArrowDown') || keys.has('KeyS'),
        turbo: keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.turbo,
        useItem: itemQueued,
      };
      itemQueued = false;
      return input;
    },
    wasPressed(code) {
      if (pressed.has(code)) {
        pressed.delete(code);
        return true;
      }
      return false;
    },
    anyTap() {
      return pointers.size > 0;
    },
    clearPressed() {
      pressed.clear();
    },
  };
}
