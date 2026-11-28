// HUD and the four screens. Everything is built from DOM so text stays crisp over
// the 3D view; the HUD only changes text and widths, never rebuilding every frame.
import { BLOCKS, BLOCK_BY_KEY } from "./blocks.js";
import { HOTBAR, MAX_LIVES, SPORES_GOAL, SPORES_TO_FEED } from "./config.js";

const SWATCH = Object.fromEntries(BLOCKS.filter(Boolean).map((b) => [b.key, `#${b.color.toString(16).padStart(6, "0")}`]));

function el(tag, cls, html) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (html !== undefined) node.innerHTML = html;
  return node;
}

function hearts(n) {
  let out = "";
  for (let i = 0; i < MAX_LIVES; i += 1) out += i < n ? "♥" : "<span class='off'>♥</span>";
  return out;
}

function clockText(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export class UI {
  constructor(hud, screens, fade) {
    this.hud = hud;
    this.screens = screens;
    this.fadeEl = fade;
    this.toasts = [];
    this.buildHud();
    const vignette = el("div", "vignette");
    this.vignette = vignette;
    this.screens.appendChild(vignette);
    this.screen = null;
  }

  buildHud() {
    this.hud.innerHTML = "";
    const top = el("div", "topline");

    const goal = el("div", "goal");
    this.goalLabel = el("div", "label", "THE SKY IS WAITING");
    this.goalLine = el("div", "line", "Grow the <b>Heart Tree</b> before dusk");
    goal.append(this.goalLabel, this.goalLine);

    const status = el("div", "status");
    this.sporeChip = this.makeChip("SUNSPORES", "0<small>/12</small>", "spores");
    this.seedChip = this.makeChip("SEEDS", "0", "");
    this.dewChip = this.makeChip("DEW", "0", "");
    this.lifeChip = this.makeChip("LIVES", hearts(MAX_LIVES), "");
    status.append(this.sporeChip.root, this.seedChip.root, this.dewChip.root, this.lifeChip.root);

    const clock = el("div", "clock");
    this.clock = clock;
    this.clockKey = el("div", "k", "<span>DUSK ARRIVES IN</span><b>7:00</b>");
    const bar = el("div", "bar");
    this.barFill = el("i");
    bar.append(this.barFill);
    clock.append(this.clockKey, bar);

    top.append(goal, status);
    this.hud.append(top, clock);

    this.crosshair = el("div", "crosshair");
    this.prompt = el("div", "prompt");
    this.toastBox = el("div", "toasts");
    this.toastBox.setAttribute("role", "status");
    this.toastBox.setAttribute("aria-live", "polite");
    this.hud.append(this.crosshair, this.prompt, this.toastBox);

    this.hotbar = el("div", "hotbar");
    this.slots = HOTBAR.map((key, index) => {
      const def = BLOCK_BY_KEY[key];
      const slot = el("div", "slot");
      slot.innerHTML = `<span class="key">${index + 1}</span>
        <span class="swatch" style="background:${SWATCH[key]}"></span>
        <span class="name">${def.label}</span>
        <span class="count">0</span>`;
      this.hotbar.append(slot);
      return { root: slot, count: slot.querySelector(".count") };
    });

    this.seedbar = el("div", "seedbar", "SEEDS <b>cloud 0</b> · <b>bloom 0</b> &nbsp;|&nbsp; <span class='on'>F</span> switch &nbsp; <span class='on'>E</span> plant");
    this.hud.append(this.seedbar, this.hotbar);
  }

  makeChip(key, value, cls) {
    const root = el("div", `chip ${cls}`);
    const k = el("div", "k", key);
    const v = el("div", "v", value);
    root.append(k, v);
    return { root, value: v };
  }

  setHudVisible(visible) {
    this.hud.classList.toggle("hidden", !visible);
  }

  update(state) {
    this.sporeChip.value.innerHTML = `${state.spores}<small>/${SPORES_GOAL}</small>`;
    this.seedChip.value.textContent = String(state.seeds.cloud + state.seeds.bloom);
    this.dewChip.value.textContent = String(state.dew);
    this.lifeChip.value.innerHTML = hearts(state.lives);

    const ratio = state.timeLeft / state.dayLength;
    this.clockKey.innerHTML = `<span>DUSK ARRIVES IN</span><b>${clockText(state.timeLeft)}</b>`;
    this.barFill.style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
    this.clock.classList.toggle("low", ratio < 0.26);

    if (state.heartPlanted && !state.heartBloomed) {
      this.goalLabel.textContent = "THE HEARTSEED STIRS";
      this.goalLine.innerHTML = `Feed it <b>${SPORES_TO_FEED} sunspores</b> at the heartstone`;
    } else if (state.heartBloomed) {
      this.goalLabel.textContent = "IN BLOOM";
      this.goalLine.innerHTML = "The Heart Tree <b>blooms</b> over the drift";
    } else {
      this.goalLabel.textContent = "THE SKY IS WAITING";
      this.goalLine.innerHTML = "Grow the <b>Heart Tree</b> before dusk";
    }

    this.slots.forEach((slot, index) => {
      const key = HOTBAR[index];
      slot.count.textContent = String(state.inventory.blocks[key] ?? 0);
      slot.root.classList.toggle("active", index === state.slot);
    });

    this.seedbar.innerHTML = `SEEDS <b>cloud ${state.seeds.cloud}</b> · <b>bloom ${state.seeds.bloom}</b>
      &nbsp;|&nbsp; planting <b class="on">${state.seedKind}seed</b> &nbsp; <span class="on">F</span> switch &nbsp; <span class="on">E</span> plant`;

    this.crosshair.classList.toggle("grow", state.growHint);
    if (state.prompt) {
      this.prompt.textContent = state.prompt;
      this.prompt.classList.add("show");
    } else {
      this.prompt.classList.remove("show");
    }
  }

  toast(text, kind = "") {
    const node = el("div", `toast ${kind}`, text);
    this.toastBox.append(node);
    this.toasts.push(node);
    while (this.toasts.length > 4) {
      const old = this.toasts.shift();
      old.remove();
    }
    window.setTimeout(() => {
      node.style.opacity = "0";
      node.style.transition = "opacity .4s";
      window.setTimeout(() => node.remove(), 420);
    }, 2600);
  }

  clearToast() {
    this.toastBox.innerHTML = "";
    this.toasts = [];
  }

  clearScreen() {
    for (const node of [...this.screens.querySelectorAll(".screen")]) node.remove();
    this.screen = null;
  }

  screenPanel(inner, cls = "screen") {
    this.clearScreen();
    const wrap = el("div", cls);
    const panel = el("div", "panel", inner);
    wrap.append(panel);
    this.screens.append(wrap);
    wrap.addEventListener("mousedown", (event) => event.stopPropagation());
    this.screen = wrap;
    return { wrap, panel };
  }

  showTitle(seed, onStart) {
    this.clearToast();
    this.setHudVisible(false);
    const { panel } = this.screenPanel(`
      <div class="eyebrow">A SKY-GARDEN OF GROWING BLOCKS</div>
      <h1>Verdant <em>Drift</em></h1>
      <p class="tagline">Mining gives you a handful of blocks. <b>Seeds give you a forest.</b>
        Plant them on loam, tend three growth stages, water them with dew, and harvest the blocks
        you need to bridge three drifting islands and grow the Heart Tree before dusk.</p>
      <div class="controls">
        <div><kbd>W A S D</kbd> walk</div><div><kbd>Space</kbd> jump</div>
        <div><kbd>Mouse</kbd> look</div><div><kbd>Left</kbd> mine block</div>
        <div><kbd>Right</kbd> place block</div><div><kbd>1–5</kbd> pick block</div>
        <div><kbd>E</kbd> plant seed / feed Heartseed</div><div><kbd>Q</kbd> water with dew</div>
        <div><kbd>F</kbd> switch seed</div><div><kbd>Esc</kbd> pause · <kbd>R</kbd> restart</div>
      </div>
      <button class="cta" type="button">Enter the drift <small>seed ${seed}</small></button>
      <div class="hintline">Collect 12 sunspores from glowcaps. Feed 8 to the Heartseed. Mind the clock.</div>
    `, "screen title-screen");
    panel.querySelector(".cta").addEventListener("click", onStart);
  }

  showPause(onResume) {
    const { panel } = this.screenPanel(`
      <div class="eyebrow">THE DRIFT HOLDS ITS BREATH</div>
      <h1 style="font-size:38px">Paused</h1>
      <p class="tagline">The dusk clock is stopped. Take your time.</p>
      <button class="cta" type="button">Back to the sky <small>Esc</small></button>
      <div class="hintline">R restarts the whole sky. M mutes the drift.</div>
    `, "screen card");
    panel.querySelector(".cta").addEventListener("click", onResume);
  }

  showResult(kind, { reason, stats, onRestart }) {
    const win = kind === "win";
    const { panel } = this.screenPanel(`
      <div class="eyebrow">${win ? "THE HEART TREE BLOOMS" : "THE ISLANDS WITHER"}</div>
      <h1 style="font-size:${win ? 46 : 42}px">${win ? "Dusk, <em>outgrown</em>" : reason}</h1>
      <p class="tagline">${win
        ? "The Heart Tree opens over the chain and its light holds the dusk back. The drift will keep growing."
        : "The sky-chain dims and the seeds go quiet. Every garden gets another dawn."}</p>
      <div class="result-stats">
        <div class="stat"><div class="k">TIME LEFT</div><div class="v">${clockText(stats.timeLeft)}</div></div>
        <div class="stat"><div class="k">BLOCKS MINED</div><div class="v">${stats.mined}</div></div>
        <div class="stat"><div class="k">SEEDS GROWN</div><div class="v">${stats.grown}</div></div>
      </div>
      <button class="cta" type="button">Plant another sky <small>R</small></button>
      <div class="hintline">Sunspores gathered: ${stats.spores}/${SPORES_GOAL} · lives left: ${stats.lives}</div>
    `, win ? "screen side-right card" : "screen card");
    panel.querySelector(".cta").addEventListener("click", onRestart);
  }

  shake() {
    this.hud.classList.remove("shake");
    void this.hud.offsetWidth;
    this.hud.classList.add("shake");
  }

  fade(on) {
    this.fadeEl.classList.toggle("on", on);
  }
}
