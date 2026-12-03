// Keyboard and touch, read as one thing. Keys and fingers are tracked by
// whatever pressed them, so letting go of one binding keeps any other binding
// for the same move held down.

export const PRESS_START = 1;
export const PRESS_PAUSE = 2;

// Physical key code -> the move it means.
const KEY_MOVES = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake',
};

export function makeControls(target) {
  const pressed = new Map();
  let queued = 0;

  function clearAll() {
    pressed.clear();
    queued = 0;
  }

  window.addEventListener('keydown', (event) => {
    const move = KEY_MOVES[event.code];
    if (move) pressed.set(event.code, move);
    else if (event.code === 'Space' || event.code === 'Enter') {
      if (!event.repeat) queued |= PRESS_START;
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      if (!event.repeat) queued |= PRESS_PAUSE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => pressed.delete(event.code));
  window.addEventListener('blur', clearAll);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearAll();
  });

  // A click anywhere on the canvas means "start".
  target.addEventListener('pointerdown', () => { queued |= PRESS_START; });

  // The on-screen driving buttons, one finger each.
  for (const button of document.querySelectorAll('[data-drive]')) {
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (button.dataset.drive === 'pause') {
        queued |= PRESS_PAUSE;
        return;
      }
      button.setPointerCapture(event.pointerId);
      pressed.set(event.pointerId, button.dataset.drive);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, (event) => pressed.delete(event.pointerId));
    }
  }

  function held(move) {
    for (const value of pressed.values()) if (value === move) return 1;
    return 0;
  }

  return {
    release: () => pressed.clear(),
    steer: () => held('right') - held('left'),
    pedal: () => held('gas') - held('brake'),
    takePresses() {
      const taken = queued;
      queued = 0;
      return taken;
    },
  };
}
