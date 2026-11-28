// HUD and screens for Verdant Drift: sunspores, seeds, dew, lives, the dusk bar,
// the objective line, the hotbar, and the title, pause and end overlays.

import { B, BLOCK, HOTBAR, SUNSPORE_GOAL, UI as TEXT } from './config.js';

export class UI {
  constructor() {
    this.el = {
      hud: document.getElementById('hud'),
      title: document.getElementById('title'),
      pause: document.getElementById('pause'),
      end: document.getElementById('end'),
      goal: document.getElementById('goal'),
      sunspores: document.getElementById('sunspores'),
      seeds: document.getElementById('seeds'),
      dew: document.getElementById('dew'),
      plants: document.getElementById('plants'),
      hearts: document.getElementById('hearts'),
      duskFill: document.getElementById('dusk-fill'),
      duskLabel: document.getElementById('dusk-label'),
      hotbar: document.getElementById('hotbar'),
      toast: document.getElementById('toast'),
      heartsBig: null,
      endTitle: document.getElementById('end-title'),
      endBody: document.getElementById('end-body'),
      endStats: document.getElementById('end-stats'),
      seedLabel: document.getElementById('seed-label'),
      startButton: document.getElementById('start-button'),
      pauseButton: document.getElementById('pause-button'),
      resumeButton: document.getElementById('resume-button'),
      restartButton: document.getElementById('restart-button'),
      endRestart: document.getElementById('end-restart'),
    };
    this.toastTimer = 0;
    this.slots = [];
    this.buildHotbar();
    this.tick = 0;
  }

  buildHotbar() {
    this.el.hotbar.innerHTML = '';
    HOTBAR.forEach((kind, index) => {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.innerHTML = `
        <span class="slot-key">${index + 1}</span>
        <span class="slot-swatch" data-kind="${BLOCK[kind].name}"></span>
        <span class="slot-name">${BLOCK[kind].label}</span>
        <span class="slot-count">0</span>`;
      this.el.hotbar.appendChild(slot);
      this.slots.push({ root: slot, count: slot.querySelector('.slot-count') });
    });
  }

  showTitle() {
    this.el.title.classList.remove('hidden');
    this.el.pause.classList.add('hidden');
    this.el.end.classList.add('hidden');
    this.el.hud.classList.add('hidden');
  }

  hideTitle() {
    this.el.title.classList.add('hidden');
    this.el.hud.classList.remove('hidden');
  }

  showPause() {
    this.el.pause.classList.remove('hidden');
  }

  hidePause() {
    this.el.pause.classList.add('hidden');
  }

  showEnd(kind, stats) {
    this.el.end.classList.remove('hidden');
    this.el.hud.classList.add('hidden');
    const win = kind === 'win';
    this.el.endTitle.textContent = win ? 'THE HEART TREE BLOOMS' : 'THE ISLANDS WITHER';
    this.el.endTitle.dataset.kind = win ? 'win' : 'lose';
    this.el.endBody.textContent = win
      ? 'Roots thread the sky and the dusk rolls back. Verdant Drift is yours to garden.'
      : stats.reason === 'dusk'
        ? 'Dusk arrived before the Heartseed could be fed. The islands go quiet and grey.'
        : 'You fell from the islands one time too many. The void keeps what it catches.';
    this.el.endStats.innerHTML = `
      <div><span>Sunspores</span><b>${stats.sunspores}/${SUNSPORE_GOAL}</b></div>
      <div><span>Seeds grown</span><b>${stats.planted}</b></div>
      <div><span>Seedbeds watered</span><b>${stats.watered}</b></div>
      <div><span>Blocks mined</span><b>${stats.mined}</b></div>
      <div><span>Blocks placed</span><b>${stats.placed}</b></div>
      <div><span>Time at the end</span><b>${stats.time}</b></div>`;
    this.el.endRestart.textContent = 'Press R to grow again';
  }

  hideEnd() {
    this.el.end.classList.add('hidden');
  }

  setSeed(seed) {
    if (this.el.seedLabel) this.el.seedLabel.textContent = `world seed ${seed}`;
  }

  update(state, dt) {
    this.tick += dt;
    this.el.sunspores.innerHTML = `<b>${state.sunspores}</b><span>/${SUNSPORE_GOAL}</span>`;
    this.el.seeds.textContent = String(state.seeds);
    this.el.dew.textContent = String(state.dew);
    this.el.plants.textContent = String(state.plants);
    this.el.hearts.innerHTML = [0, 1, 2]
      .map((i) => `<span class="heart ${i < state.lives ? '' : 'gone'}">&#9829;</span>`)
      .join('');
    const remaining = Math.max(0, state.timeLeft);
    const minutes = Math.floor(remaining / 60);
    const seconds = Math.floor(remaining % 60);
    this.el.duskLabel.textContent = `Dusk in ${minutes}:${String(seconds).padStart(2, '0')}`;
    this.el.duskFill.style.width = `${Math.max(0, Math.min(100, (remaining / state.dayLength) * 100))}%`;
    this.el.duskFill.dataset.low = remaining < 90 ? 'true' : 'false';

    const goal = state.heartBloomed
      ? TEXT.goalBloom
      : state.heartPlanted
        ? `${TEXT.goalFeed} (${state.heartFed}/${state.feedNeed})`
        : TEXT.goalSeed;
    if (this.el.goal.textContent !== goal) this.el.goal.textContent = goal;

    HOTBAR.forEach((kind, index) => {
      const slot = this.slots[index];
      const count = kind === B.HEARTWOOD ? state.heartseed : state.inventory[kind] ?? 0;
      slot.count.textContent = String(count);
      slot.root.classList.toggle('selected', index === state.selected);
      slot.root.classList.toggle('empty', count <= 0);
    });

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.el.toast.classList.remove('show');
    }
  }

  toast(message, duration = 2.6) {
    this.el.toast.textContent = message;
    this.el.toast.classList.add('show');
    this.toastTimer = duration;
  }

  /** Red flash when a life is lost. */
  flash() {
    document.body.classList.remove('flash');
    // Restart the CSS animation.
    void document.body.offsetWidth;
    document.body.classList.add('flash');
    setTimeout(() => document.body.classList.remove('flash'), 420);
  }
}
