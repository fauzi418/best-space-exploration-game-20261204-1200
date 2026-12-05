// Astra Surveyor — input: keyboard thrust, mouse autopilot, scan key.
// Nothing here touches the game state; it only reports what the player did.
export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, clicked: false, worldX: 0, worldY: 0 };

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'brake',
    KeyE: 'scan',
    KeyR: 'refuel',
    Enter: 'confirm',
    KeyM: 'mute',
  };

  function onKeyDown(event) {
    const action = KEYMAP[event.code];
    if (action) {
      keys.add(action);
      // Arrows and space scroll the page in a browser; the game owns them.
      event.preventDefault();
    }
  }
  function onKeyUp(event) {
    const action = KEYMAP[event.code];
    if (action) keys.delete(action);
  }
  function onBlur() {
    keys.clear();
  }
  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  }
  function onClick(event) {
    onMouseMove(event);
    mouse.clicked = true;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('click', onClick);

  return {
    keys,
    mouse,
    isDown(action) {
      return keys.has(action);
    },
    // One-shot: the caller takes the click and clears it.
    takeClick() {
      const was = mouse.clicked;
      mouse.clicked = false;
      return was;
    },
    // One-shot for confirm keys pressed between frames.
    takeConfirm() {
      if (keys.has('confirm')) {
        keys.delete('confirm');
        return true;
      }
      return false;
    },
  };
}
