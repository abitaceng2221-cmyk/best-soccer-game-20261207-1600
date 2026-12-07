// Keyboard and mouse state, sampled once per frame by the match
// loop. Held keys live in a set; one-shot actions (pass, switch,
// pause) are queued as flags the loop consumes and clears, so a tap
// between frames is never lost.

export const input = {
  keys: new Set(),
  mouse: { x: 900, y: 400, down: false, rightDown: false },
  passQueued: false,
  throughQueued: false,
  switchQueued: false,
  pauseQueued: false,
  restartQueued: false,
  shootHeld: false,
};

const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

export function attachInput(canvas) {
  window.addEventListener('keydown', (event) => {
    if (MOVE_KEYS.includes(event.code) || event.code === 'Space') event.preventDefault();
    if (event.repeat) return;
    input.keys.add(event.code);
    if (event.code === 'KeyJ' || event.code === 'KeyZ') input.passQueued = true;
    if (event.code === 'KeyL' || event.code === 'KeyC') input.throughQueued = true;
    if (event.code === 'KeyQ' || event.code === 'Tab') {
      event.preventDefault();
      input.switchQueued = true;
    }
    if (event.code === 'KeyP' || event.code === 'Escape') input.pauseQueued = true;
    if (event.code === 'KeyR') input.restartQueued = true;
    if (event.code === 'KeyK' || event.code === 'KeyX') input.shootHeld = true;
  });

  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
    if (event.code === 'KeyK' || event.code === 'KeyX') input.shootHeld = false;
  });

  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
  };

  canvas.addEventListener('mousemove', toCanvas);
  canvas.addEventListener('mousedown', (event) => {
    toCanvas(event);
    if (event.button === 0) {
      input.mouse.down = true;
      input.passQueued = true;
    }
    if (event.button === 2) {
      input.mouse.rightDown = true;
      input.shootHeld = true;
    }
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) input.mouse.down = false;
    if (event.button === 2) {
      input.mouse.rightDown = false;
      if (!input.keys.has('KeyK') && !input.keys.has('KeyX')) input.shootHeld = false;
    }
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}

// Movement vector from the held keys, normalised so diagonals are
// not faster than straight runs.
export function moveVector() {
  let x = 0;
  let y = 0;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) x -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) x += 1;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) y -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) y += 1;
  const len = Math.hypot(x, y);
  if (len === 0) return { x: 0, y: 0 };
  return { x: x / len, y: y / len };
}

export function sprintHeld() {
  return input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');
}

// Clear the one-shot flags after the loop has acted on them.
export function consumeActions() {
  const taken = {
    pass: input.passQueued,
    through: input.throughQueued,
    switchPlayer: input.switchQueued,
    pause: input.pauseQueued,
    restart: input.restartQueued,
  };
  input.passQueued = false;
  input.throughQueued = false;
  input.switchQueued = false;
  input.pauseQueued = false;
  input.restartQueued = false;
  return taken;
}
