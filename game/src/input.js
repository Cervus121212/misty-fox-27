export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = {};
    this.jumpQueued = false;
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.leftClick = false;
    this.rightClick = false;
    this.plant = false;
    this.water = false;
    this.restart = false;
    this.pause = false;
    this.hotbar = 1;
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      this.keys[k] = true;
      if (k === ' ') { this.jumpQueued = true; e.preventDefault(); }
      if (k === 'e') this.plant = true;
      if (k === 'q') this.water = true;
      if (k === 'r') this.restart = true;
      if (k === 'escape') this.pause = true;
      if (k >= '1' && k <= '5') this.hotbar = parseInt(k);
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.key.toLowerCase()] = false;
    });
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === this.canvas) {
        this.mouseDX += e.movementX;
        this.mouseDY += e.movementY;
      }
    });
    canvas.addEventListener('click', () => {
      if (document.pointerLockElement !== this.canvas) {
        try { canvas.requestPointerLock(); } catch(e){}
      }
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) this.leftClick = true;
      if (e.button === 2) this.rightClick = true;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  consumeJump() { const v = this.jumpQueued; this.jumpQueued = false; return v; }
  consumeLeft() { const v = this.leftClick; this.leftClick = false; return v; }
  consumeRight() { const v = this.rightClick; this.rightClick = false; return v; }
  consumePlant() { const v = this.plant; this.plant = false; return v; }
  consumeWater() { const v = this.water; this.water = false; return v; }
  consumeRestart() { const v = this.restart; this.restart = false; return v; }
  consumePause() { const v = this.pause; this.pause = false; return v; }
  getLookDelta() { const d = {x:this.mouseDX, y:this.mouseDY}; this.mouseDX=0; this.mouseDY=0; return d; }
}
