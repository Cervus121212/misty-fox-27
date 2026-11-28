// Keyboard + mouse input, pointer lock and the action map. The game reacts to
// held mouse buttons with its own cooldowns, so bridging feels steady.

export class Input {
  constructor(canvas, handlers = {}) {
    this.canvas = canvas;
    this.handlers = {
      onBreak: () => {},
      onPlace: () => {},
      onPlant: () => {},
      onWater: () => {},
      onSelect: () => {},
      onRestart: () => {},
      onPause: () => {},
      onLook: () => {},
      onLockChange: () => {},
      ...handlers,
    };
    this.keys = new Set();
    this.held = { left: false, right: false };
    this.locked = false;
    this.enabled = true;
    this.bind();
  }

  get forward() { return this.keys.has('KeyW'); }
  get back() { return this.keys.has('KeyS'); }
  get left() { return this.keys.has('KeyA'); }
  get right() { return this.keys.has('KeyD'); }
  get jump() { return this.keys.has('Space'); }

  bind() {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code === 'Tab') e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (!this.enabled) return;

      switch (e.code) {
        case 'KeyE': this.handlers.onPlant(); break;
        case 'KeyQ': this.handlers.onWater(); break;
        case 'KeyR': this.handlers.onRestart(); break;
        case 'Escape': this.handlers.onPause(); break;
        case 'Digit1': this.handlers.onSelect(0); break;
        case 'Digit2': this.handlers.onSelect(1); break;
        case 'Digit3': this.handlers.onSelect(2); break;
        case 'Digit4': this.handlers.onSelect(3); break;
        case 'Digit5': this.handlers.onSelect(4); break;
        default: break;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.held.left = false;
      this.held.right = false;
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      if (e.button === 0) {
        this.held.left = true;
        this.handlers.onBreak();
      } else if (e.button === 2) {
        this.held.right = true;
        this.handlers.onPlace();
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.held.left = false;
      if (e.button === 2) this.held.right = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.handlers.onLook(e.movementX || 0, e.movementY || 0);
    });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked) {
        this.held.left = false;
        this.held.right = false;
        this.keys.clear();
      }
      this.handlers.onLockChange(this.locked);
    });
  }

  get move() {
    return {
      forward: this.forward,
      back: this.back,
      left: this.left,
      right: this.right,
      jump: this.jump,
    };
  }

  requestLock() {
    if (this.locked) return;
    const p = this.canvas.requestPointerLock?.();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  }

  exitLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  releaseAll() {
    this.keys.clear();
    this.held.left = false;
    this.held.right = false;
  }
}
