export class UI {
  constructor() {
    this.title = document.getElementById('title');
    this.hud = document.getElementById('hud');
    this.overlay = document.getElementById('overlay');
    this.crosshair = document.getElementById('crosshair');
    this.sunsporesEl = document.getElementById('sunspores');
    this.seedsEl = document.getElementById('seeds');
    this.livesEl = document.getElementById('lives');
    this.timerBar = document.getElementById('timerbar');
    this.goalEl = document.getElementById('goal');
  }
  showTitle() {
    if (this.title) this.title.style.display = 'flex';
    if (this.hud) this.hud.style.display = 'none';
    if (this.crosshair) this.crosshair.style.display = 'none';
    const tb = document.getElementById('timerbarwrap'); if (tb) tb.style.display = 'none';
    const g = document.getElementById('goal'); if (g) g.style.display = 'none';
  }
  hideTitle() {
    if (this.title) this.title.style.display = 'none';
    if (this.hud) this.hud.style.display = 'block';
    if (this.crosshair) this.crosshair.style.display = 'block';
    const tb = document.getElementById('timerbarwrap'); if (tb) tb.style.display = 'block';
    const g = document.getElementById('goal'); if (g) g.style.display = 'block';
  }
  showHUD() { if (this.hud) this.hud.style.display = 'block'; }
  updateHUD({sunspores, seeds, lives, time, dayLength}) {
    if (this.sunsporesEl) this.sunsporesEl.textContent = `Sunspores: ${sunspores}/12`;
    if (this.seedsEl) this.seedsEl.textContent = `Seeds: ${seeds}`;
    if (this.livesEl) this.livesEl.textContent = `Lives: ${'♥'.repeat(Math.max(0,lives))}`;
    if (this.timerBar) {
      const pct = Math.max(0, 1 - time/dayLength);
      this.timerBar.style.width = (pct*100) + '%';
    }
  }
  showOverlay(title, sub) {
    if (this.overlay) {
      this.overlay.style.display = 'flex';
      this.overlay.querySelector('#ovTitle').textContent = title;
      this.overlay.querySelector('#ovSub').textContent = sub || '';
    }
  }
  hideOverlay() { if (this.overlay) this.overlay.style.display = 'none'; }
}
