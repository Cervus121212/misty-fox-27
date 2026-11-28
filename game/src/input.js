// Keyboard and mouse for Verdant Drift: pointer-lock look, WASD state and one-shot
// action hooks. Nothing here knows about the world; main.js wires the actions up.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = Object.create(null);
    this.lookX = 0;
    this.lookY = 0;
    this.locked = false;
    this.enabled = false;
    this.handlers = {};
    this.dragging = false;
    this.lastX = 0;
    this.lastY = 0;
    this.bind();
  }

  on(handlers) {
    this.handlers = { ...this.handlers, ...handlers };
  }

  bind() {
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Tab') event.preventDefault();
      this.keys[event.code] = true;
      if (['KeyE', 'KeyQ', 'KeyR', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Escape'].includes(event.code)) {
        event.preventDefault();
      }
      if (!this.enabled) return;
      switch (event.code) {
        case 'KeyE':
          this.handlers.plant?.();
          break;
        case 'KeyQ':
          this.handlers.water?.();
          break;
        case 'KeyR':
          this.handlers.restart?.();
          break;
        case 'Escape':
          this.handlers.pause?.();
          break;
        default:
          if (event.code.startsWith('Digit')) {
            const slot = Number(event.code.slice(5)) - 1;
            if (slot >= 0 && slot < 5) this.handlers.hotbar?.(slot);
          }
      }
    });

    window.addEventListener('keyup', (event) => {
      this.keys[event.code] = false;
    });

    window.addEventListener('blur', () => {
      this.keys = Object.create(null);
    });

    this.canvas.addEventListener('mousedown', (event) => {
      if (!this.enabled) return;
      if (!this.locked) {
        this.requestLock();
        return;
      }
      if (event.button === 0) this.handlers.mine?.();
      if (event.button === 2) this.handlers.place?.();
    });

    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked && this.enabled) this.handlers.unlock?.();
      if (this.locked) this.handlers.lock?.();
    });

    document.addEventListener('mousemove', (event) => {
      if (this.locked) {
        this.lookX += event.movementX;
        this.lookY += event.movementY;
        return;
      }
      // Fallback for environments without pointer lock (automated playtests).
      if (this.dragging) {
        this.lookX += event.clientX - this.lastX;
        this.lookY += event.clientY - this.lastY;
        this.lastX = event.clientX;
        this.lastY = event.clientY;
      }
    });

    this.canvas.addEventListener('mousedown', (event) => {
      if (event.button === 0 && !this.locked) {
        this.dragging = true;
        this.lastX = event.clientX;
        this.lastY = event.clientY;
      }
    });

    window.addEventListener('mouseup', () => {
      this.dragging = false;
    });
  }

  requestLock() {
    if (this.canvas.requestPointerLock) {
      const result = this.canvas.requestPointerLock();
      if (result && typeof result.catch === 'function') result.catch(() => {});
    }
  }

  /** Look delta for this frame, consumed once. */
  consumeLook() {
    const out = { x: this.lookX, y: this.lookY };
    this.lookX = 0;
    this.lookY = 0;
    return out;
  }

  axis() {
    const forward = (this.keys.KeyW ? 1 : 0) - (this.keys.KeyS ? 1 : 0);
    const strafe = (this.keys.KeyD ? 1 : 0) - (this.keys.KeyA ? 1 : 0);
    return { forward, strafe, jump: !!this.keys.Space };
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) {
      this.keys = Object.create(null);
      if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    }
  }

  /** Automation hook: playtests can press keys without a real keyboard. */
  press(code, down = true) {
    this.keys[code] = down;
  }
}
