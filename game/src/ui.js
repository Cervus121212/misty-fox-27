// HUD and overlay screens. The DOM lives in index.html; this module owns every
// read-out: sunspores, hearts, dusk bar, hotbar, toasts and end screens.

import { HOTBAR, CONFIG } from './config.js';

const KIND_META = {
  loam: { color: '#7fae4c', label: 'Loam' },
  cloudwood: { color: '#c09a6f', label: 'Cloudwood' },
  leafbloom: { color: '#6dc46b', label: 'Leafbloom' },
  bloomstone: { color: '#c08ab0', label: 'Bloomstone' },
  glowcap: { color: '#66d8c2', label: 'Glowcap' },
};

export class GameUI {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.el = {
      hud: $('hud'),
      spores: $('spore-count'),
      sporeMeter: $('spore-meter'),
      hearts: $('lives'),
      timerFill: $('timer-fill'),
      timerLabel: $('timer-label'),
      goal: $('goal-line'),
      heartLine: $('heart-line'),
      hotbar: $('hotbar'),
      toast: $('toast'),
      hint: $('hint'),
      crosshair: $('crosshair'),
      title: $('title-screen'),
      startBtn: $('start-btn'),
      pause: $('pause-screen'),
      resumeBtn: $('resume-btn'),
      win: $('win-screen'),
      winStats: $('win-stats'),
      winRestart: $('win-restart'),
      wither: $('wither-screen'),
      witherReason: $('wither-reason'),
      witherStats: $('wither-stats'),
      witherRestart: $('wither-restart'),
      vignette: $('dusk-vignette'),
      selected: $('selected-kind'),
      dew: $('dew-count'),
      loading: $('loading'),
      pauseBtn: $('pause-btn'),
      muteBtn: $('mute-btn'),
    };
    this.slots = [];
    this.toastTimer = null;
    this.toastHideAt = 0;
    this.buildHotbar();
    this.setDew(CONFIG.dewStart);
  }

  buildHotbar() {
    if (!this.el.hotbar) return;
    this.el.hotbar.innerHTML = '';
    HOTBAR.forEach((kind, i) => {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.dataset.kind = kind;
      slot.innerHTML = `
        <span class="slot-key">${i + 1}</span>
        <span class="slot-icon" style="--block-color:${KIND_META[kind].color}"></span>
        <span class="slot-name">${KIND_META[kind].label}</span>
        <span class="slot-count">0</span>
        <span class="slot-seed">0 seeds</span>
      `;
      this.el.hotbar.appendChild(slot);
      this.slots.push(slot);
    });
  }

  setSpores(count, total = CONFIG.sunsporeTotal) {
    if (this.el.spores) this.el.spores.textContent = `${count} / ${total}`;
    if (this.el.sporeMeter) this.el.sporeMeter.style.width = `${Math.min(100, (count / total) * 100)}%`;
  }

  setLives(lives) {
    if (!this.el.hearts) return;
    const hearts = [];
    for (let i = 0; i < CONFIG.lives; i += 1) {
      hearts.push(`<span class="heart ${i < lives ? 'full' : 'empty'}">${i < lives ? '♥' : '♡'}</span>`);
    }
    this.el.hearts.innerHTML = hearts.join('');
  }

  setTimer(remaining, total) {
    const clamped = Math.max(0, remaining);
    const pct = Math.max(0, Math.min(1, clamped / total));
    if (this.el.timerFill) {
      this.el.timerFill.style.width = `${pct * 100}%`;
      this.el.timerFill.classList.toggle('low', pct < 0.25);
    }
    if (this.el.timerLabel) {
      const m = Math.floor(clamped / 60);
      const s = Math.floor(clamped % 60).toString().padStart(2, '0');
      this.el.timerLabel.textContent = `dusk in ${m}:${s}`;
    }
  }

  setDusk(progress) {
    if (this.el.vignette) {
      const intensity = Math.max(0, Math.min(1, (progress - 0.5) / 0.5));
      this.el.vignette.style.opacity = (intensity * 0.5).toFixed(3);
    }
  }

  setHeart(planted, fed) {
    if (!this.el.heartLine) return;
    if (!planted) {
      this.el.heartLine.textContent = 'Heart Tree: seed not planted';
      this.el.heartLine.classList.remove('blooming');
    } else {
      this.el.heartLine.textContent = `Heart Tree: ${Math.min(fed, CONFIG.heartFeed)} / ${CONFIG.heartFeed} sunspores`;
      this.el.heartLine.classList.toggle('blooming', fed >= CONFIG.heartFeed);
    }
  }

  setHotbar(selected, inventory, seeds) {
    this.slots.forEach((slot, i) => {
      const kind = HOTBAR[i];
      slot.classList.toggle('selected', i === selected);
      const count = slot.querySelector('.slot-count');
      const seed = slot.querySelector('.slot-seed');
      if (count) count.textContent = String(inventory[kind] ?? 0);
      if (seed) seed.textContent = `${seeds[kind] ?? 0} seeds`;
    });
    if (this.el.selected) this.el.selected.textContent = KIND_META[HOTBAR[selected]].label;
  }

  setGoal(text) {
    if (this.el.goal) this.el.goal.textContent = text;
  }

  setDew(dew) {
    if (this.el.dew) this.el.dew.textContent = String(dew);
  }

  toast(text, duration = 2600) {
    if (!this.el.toast) return;
    this.el.toast.textContent = text;
    this.el.toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.el.toast.classList.remove('show');
    }, duration);
  }

  hint(text) {
    if (!this.el.hint) return;
    if (this.el.hint.textContent === text) return;
    this.el.hint.textContent = text || '';
    this.el.hint.classList.toggle('show', Boolean(text));
  }

  hideAll() {
    for (const key of ['title', 'pause', 'win', 'wither']) {
      this.el[key]?.classList.add('hidden');
      this.el[key]?.classList.remove('visible');
    }
  }

  showTitle() {
    this.hideAll();
    this.el.title?.classList.remove('hidden');
    this.el.title?.classList.add('visible');
    this.el.hud?.classList.add('hidden');
    this.el.hotbar?.classList.add('hidden');
  }

  showPlaying() {
    this.hideAll();
    this.el.hud?.classList.remove('hidden');
    this.el.hotbar?.classList.remove('hidden');
    this.el.title?.classList.add('hidden');
  }

  showPause() {
    this.el.pause?.classList.remove('hidden');
    this.el.pause?.classList.add('visible');
  }

  hidePause() {
    this.el.pause?.classList.add('hidden');
    this.el.pause?.classList.remove('visible');
  }

  showWin(stats) {
    this.hideAll();
    this.el.win?.classList.remove('hidden');
    this.el.win?.classList.add('visible');
    if (this.el.winStats) this.el.winStats.innerHTML = stats;
    this.el.hotbar?.classList.add('hidden');
  }

  showWither(reason, stats) {
    this.hideAll();
    this.el.wither?.classList.remove('hidden');
    this.el.wither?.classList.add('visible');
    if (this.el.witherReason) this.el.witherReason.textContent = reason;
    if (this.el.witherStats) this.el.witherStats.innerHTML = stats;
    this.el.hotbar?.classList.add('hidden');
  }

  setLoading(done) {
    if (!this.el.loading) return;
    this.el.loading.classList.toggle('hidden', done);
  }
}

export { KIND_META };
