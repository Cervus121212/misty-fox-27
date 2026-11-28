// Keyboard, mouse-look and clicks. The game reads held state each frame and drains
// one-shot key presses, so no action ever fires twice for a single tap.
const MOVE_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"]);

export function createInput(canvas) {
  const keys = new Set();
  const pressed = [];
  const mouse = { dx: 0, dy: 0 };
  const buttons = { left: false, right: false };
  const listeners = {};
  let locked = false;
  let wheel = 0;

  function onKeyDown(event) {
    if (event.repeat) return;
    if (MOVE_KEYS.has(event.code)) event.preventDefault();
    keys.add(event.code);
    pressed.push(event.code);
    if (event.code === "Tab") event.preventDefault();
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onMouseMove(event) {
    if (!locked) return;
    mouse.dx += event.movementX;
    mouse.dy += event.movementY;
  }

  function onMouseDown(event) {
    if (event.button === 0) buttons.left = true;
    if (event.button === 2) buttons.right = true;
  }

  function onMouseUp(event) {
    if (event.button === 0) buttons.left = false;
    if (event.button === 2) buttons.right = false;
  }

  function onLockChange() {
    locked = document.pointerLockElement === canvas;
    if (!locked) {
      buttons.left = false;
      buttons.right = false;
      keys.clear();
    }
    listeners.lock?.(locked);
  }

  function onWheel(event) {
    wheel += Math.sign(event.deltaY);
    if (locked) event.preventDefault();
  }

  function requestLock() {
    if (document.pointerLockElement === canvas) return Promise.resolve();
    const result = canvas.requestPointerLock?.({ unadjustedMovement: false });
    return Promise.resolve(result).catch(() => {});
  }

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("mousemove", onMouseMove);
  window.addEventListener("mousedown", onMouseDown);
  window.addEventListener("mouseup", onMouseUp);
  window.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("blur", () => {
    keys.clear();
    buttons.left = false;
    buttons.right = false;
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  document.addEventListener("pointerlockchange", onLockChange);

  return {
    canvas,
    requestLock,
    isLocked: () => locked,
    down: (code) => keys.has(code),
    get left() { return buttons.left; },
    get right() { return buttons.right; },
    consumeMouse() {
      const out = { dx: mouse.dx, dy: mouse.dy };
      mouse.dx = 0;
      mouse.dy = 0;
      return out;
    },
    takeWheel() {
      const out = wheel;
      wheel = 0;
      return out;
    },
    takePresses() {
      return pressed.splice(0, pressed.length);
    },
    onLockChange(fn) {
      listeners.lock = fn;
    },
    dispose() {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("wheel", onWheel);
      document.removeEventListener("pointerlockchange", onLockChange);
    },
  };
}

export function moveAxis(input) {
  let forward = 0;
  let strafe = 0;
  if (input.down("KeyW") || input.down("ArrowUp")) forward += 1;
  if (input.down("KeyS") || input.down("ArrowDown")) forward -= 1;
  if (input.down("KeyD") || input.down("ArrowRight")) strafe += 1;
  if (input.down("KeyA") || input.down("ArrowLeft")) strafe -= 1;
  return { forward, strafe };
}
