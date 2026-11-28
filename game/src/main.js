// Verdant Drift: bootstrap, game loop and the rules that tie mining, seedgrowth,
// the dusk clock and the Heart Tree together.

import * as THREE from 'three';
import { B, DAY_SECONDS, DEFAULT_SEED, HEART_FEED, HOTBAR, PLAYER, SUNSPORE_GOAL } from './config.js';
import { World } from './world.js';
import { Player } from './player.js';
import { Growth } from './growth.js';
import { Sky } from './sky.js';
import { AudioEngine } from './audio.js';
import { Particles } from './particles.js';
import { UI } from './ui.js';
import { Input } from './input.js';
import { applyShot } from './shots.js';
import { blockColor } from './blocks.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) && seedParam > 0 ? seedParam >>> 0 : DEFAULT_SEED;
const shotName = params.get('shot');

class Game {
  constructor() {
    this.canvas = document.getElementById('view');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.08, 900);
    this.camera.rotation.order = 'YXZ';

    this.world = new World(seed);
    this.scene.add(this.world.group);
    this.sky = new Sky(this.scene, seed);
    this.player = new Player(this.camera, this.world);
    this.growth = new Growth(this.world, this.scene);
    this.particles = new Particles(this.scene);
    this.audio = new AudioEngine();
    this.ui = new UI();
    this.input = new Input(this.canvas);
    this.ui.setSeed(seed);

    this.state = 'title';
    this.timeLeft = DAY_SECONDS;
    this.dayLength = DAY_SECONDS;
    this.sunsporesCollected = 0;
    this.won = false;
    this.frozen = false;
    this.shotMode = null;
    this.winTimer = 0;
    this.holdMine = 0;
    this.holdPlace = 0;
    this.mouseDown = { left: false, right: false };
    this.frames = 0;
    this.shotReadyDone = false;
    this.clock = new THREE.Clock();

    this.buildHighlight();
    this.bindInput();
    this.bindWindow();
    this.startLoop();
  }

  buildHighlight() {
    const geometry = new THREE.BoxGeometry(1.005, 1.005, 1.005);
    const edges = new THREE.EdgesGeometry(geometry);
    this.highlight = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.85 }));
    this.highlight.visible = false;
    this.scene.add(this.highlight);
    this.highlightGeo = geometry;
    this.highlightEdges = edges;
  }

  bindInput() {
    this.input.on({
      mine: () => this.mine(),
      place: () => this.place(),
      plant: () => this.interact(),
      water: () => this.water(),
      hotbar: (slot) => {
        this.player.selected = slot;
      },
      pause: () => this.togglePause(),
      unlock: () => {
        if (this.state === 'play') this.togglePause(true);
      },
      restart: () => {
        if (this.state === 'over' || this.state === 'play') this.restart();
      },
    });

    this.canvas.addEventListener('pointerdown', (event) => {
      if (this.state !== 'play') return;
      if (event.button === 0) this.mouseDown.left = true;
      if (event.button === 2) this.mouseDown.right = true;
      this.holdMine = 0.28;
      this.holdPlace = 0.22;
    });
    window.addEventListener('pointerup', () => {
      this.mouseDown.left = false;
      this.mouseDown.right = false;
    });

    this.ui.el.startButton.addEventListener('click', () => this.start());
    this.ui.el.resumeButton.addEventListener('click', () => this.togglePause(false));
    this.ui.el.restartButton.addEventListener('click', () => this.restart());
    this.ui.el.endRestart.addEventListener('click', () => this.restart());
  }

  bindWindow() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    });
    window.addEventListener('blur', () => this.input.setEnabled(false));
  }

  start() {
    if (this.state === 'play') return;
    this.audio.init();
    this.audio.resume();
    this.audio.pad && this.audio.setTension(0);
    this.state = 'play';
    this.frozen = false;
    this.ui.hideTitle();
    this.ui.hideEnd();
    this.ui.hidePause();
    this.input.setEnabled(true);
    this.input.requestLock();
    this.ui.toast('Break loam for seeds, press E to plant, Q to water with dew', 5);
  }

  togglePause(force) {
    if (this.state !== 'play' && this.state !== 'paused') return;
    const paused = typeof force === 'boolean' ? force : this.state === 'play';
    if (paused) {
      this.state = 'paused';
      this.ui.showPause();
      this.input.setEnabled(false);
    } else {
      this.state = 'play';
      this.ui.hidePause();
      this.input.setEnabled(true);
      this.input.requestLock();
    }
  }

  restart() {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('seed')) url.searchParams.set('seed', String(seed));
    url.searchParams.delete('shot');
    window.location.href = url.toString();
  }

  hudState() {
    return {
      sunspores: this.sunsporesCollected,
      seeds: this.player.seeds,
      dew: this.player.dew,
      plants: this.growth.count(),
      lives: this.player.lives,
      timeLeft: this.timeLeft,
      dayLength: this.dayLength,
      selected: this.player.selected,
      inventory: this.player.inventory,
      heartseed: this.player.heartseed,
      heartPlanted: this.world.heart.planted,
      heartBloomed: this.world.heart.bloomed,
      heartFed: this.world.heart.fed,
      feedNeed: HEART_FEED,
    };
  }

  stats(reason) {
    const elapsed = Math.max(0, this.dayLength - this.timeLeft);
    const minutes = Math.floor(elapsed / 60);
    const seconds = Math.floor(elapsed % 60);
    return {
      reason,
      sunspores: this.sunsporesCollected,
      planted: this.player.planted,
      watered: this.player.watered,
      mined: this.player.mined,
      placed: this.player.placed,
      time: `${minutes}:${String(seconds).padStart(2, '0')}`,
      lives: this.player.lives,
    };
  }

  mine() {
    if (this.state !== 'play' || this.frozen) return;
    const hit = this.player.mine();
    if (!hit) return;
    if (hit.protected) {
      this.ui.toast('The heartstone is rooted to the island.');
      return;
    }
    const color = blockColor(hit.kind);
    this.particles.burst(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, color, 10, { life: 0.55 });
    this.audio.dig(hit.kind);

    if (hit.kind === B.LOAM) {
      this.player.addBlock(B.LOAM, 1);
      this.player.seeds += 1;
      this.ui.toast('Loam dug — a seed fell loose', 1.5);
    } else if (hit.kind === B.MOSSROCK) {
      this.player.addBlock(B.MOSSROCK, 1);
    } else if (hit.kind === B.BLOOMSTONE) {
      this.player.addBlock(B.BLOOMSTONE, 1);
      this.player.seeds += 1;
    } else if (hit.kind === B.SKYSTONE) {
      this.player.addBlock(B.SKYSTONE, 1);
    } else if (hit.kind === B.HEARTWOOD) {
      this.player.addBlock(B.HEARTWOOD, 1);
    } else if (hit.kind === B.CLOUDWOOD) {
      const yieldFromPlant = this.growth.harvestYield(hit.x, hit.y, hit.z);
      if (yieldFromPlant) {
        this.player.addBlock(B.CLOUDWOOD, yieldFromPlant.blocks);
        this.player.seeds += yieldFromPlant.seeds;
        this.audio.harvest();
        this.ui.toast(`Grown cloudwood harvested: +${yieldFromPlant.blocks} blocks, +1 seed`, 2);
      } else {
        this.player.addBlock(B.CLOUDWOOD, 1);
      }
    } else if (hit.kind === B.LEAFBLOOM) {
      this.player.seeds += 1;
    } else if (hit.kind === B.GLOWCAP) {
      this.player.dew += 1;
      this.player.sunspores += 1;
      this.sunsporesCollected = Math.min(SUNSPORE_GOAL, this.sunsporesCollected + 1);
      this.audio.pickup();
      this.particles.sparkle(hit.x + 0.5, hit.y + 0.4, hit.z + 0.5, new THREE.Color('#b6fff0'), 8);
      this.ui.toast(`Glowcap cut: +1 sunspore, +1 dew (${this.sunsporesCollected}/${SUNSPORE_GOAL})`, 2.4);
    }
  }

  place() {
    if (this.state !== 'play' || this.frozen) return;
    if (this.nearHeart() && this.player.selected === 4) {
      this.interact();
      return;
    }
    const kind = HOTBAR[this.player.selected];
    const placed = this.player.place(kind);
    if (!placed) {
      if (kind === B.HEARTWOOD) this.ui.toast('Use E at the heartstone to plant the Heartseed', 2.2);
      return;
    }
    this.audio.place();
    this.particles.burst(placed.x + 0.5, placed.y + 0.5, placed.z + 0.5, blockColor(kind), 4, { life: 0.35, gravity: 8 });
  }

  water() {
    if (this.state !== 'play' || this.frozen) return;
    if (this.player.dew <= 0) {
      this.ui.toast('No dew — cut a glowcap crystal to fill your dew sac', 2.4);
      return;
    }
    const target = this.growth.targetNear(this.player.eyePosition(), this.player.lookDirection(), 5.5);
    if (!target) {
      this.ui.toast('Aim at a seedbed to water it', 1.8);
      return;
    }
    if (!this.growth.water(target)) {
      this.ui.toast('That seed has already been watered', 1.8);
      return;
    }
    this.player.dew -= 1;
    this.player.watered += 1;
    this.audio.water();
    this.particles.sparkle(target.x + 0.5, target.y + 0.9, target.z + 0.5, new THREE.Color('#9ff0ff'), 9);
    this.ui.toast('Dew watered the seed — growth time halved', 2.4);
  }

  nearHeart() {
    const heart = this.world.heart;
    const eye = this.player.eyePosition();
    return Math.hypot(heart.x + 0.5 - eye.x, heart.y + 0.5 - eye.y, heart.z + 0.5 - eye.z) < 7;
  }

  /** E: plant a seed on loam, or plant/feed the Heartseed at the heartstone. */
  interact() {
    if (this.state !== 'play' || this.frozen) return;
    const heart = this.world.heart;
    const hit = this.world.raycast(this.player.eyePosition(), this.player.lookDirection(), PLAYER.reach);
    const aimHeart = hit && hit.x === heart.x && hit.y === heart.y && hit.z === heart.z;

    if (aimHeart || (this.nearHeart() && this.player.selected === 4)) {
      if (!heart.planted) {
        if (this.player.heartseed <= 0) {
          this.ui.toast('You have no Heartseed', 2);
          return;
        }
        heart.planted = true;
        this.player.heartseed -= 1;
        this.buildHeartSprout();
        this.audio.plant();
        this.particles.sparkle(heart.x + 0.5, heart.y + 1, heart.z + 0.5, new THREE.Color('#ffc9d4'), 14);
        this.ui.toast('Heartseed planted — feed it 8 sunspores with E', 4);
        return;
      }
      if (!heart.bloomed) {
        if (this.player.sunspores >= HEART_FEED) {
          heart.fed = HEART_FEED;
          this.feedHeart();
        } else {
          this.ui.toast(`The Heartseed needs ${HEART_FEED} sunspores — you hold ${this.player.sunspores}`, 3);
        }
        return;
      }
    }

    // Ordinary seed planting.
    if (hit && hit.kind === B.LOAM) {
      const above = this.world.get(hit.x, hit.y + 1, hit.z);
      if (this.player.seeds <= 0) {
        this.ui.toast('No seeds — break loam or leafbloom to find more', 2.4);
        return;
      }
      if (above !== B.AIR) {
        this.ui.toast('Clear the space above the loam first', 2);
        return;
      }
      const plant = this.growth.plant(hit.x, hit.y, hit.z);
      if (!plant) {
        this.ui.toast('That seedbed is already sown', 2);
        return;
      }
      this.player.seeds -= 1;
      this.player.planted += 1;
      this.audio.plant();
      this.particles.sparkle(hit.x + 0.5, hit.y + 1.2, hit.z + 0.5, new THREE.Color('#c9f39a'), 7);
      return;
    }
    this.ui.toast('Aim at loam to plant a seed, or at the heartstone', 2.2);
  }

  buildHeartSprout() {
    const heart = this.world.heart;
    const group = new THREE.Group();
    group.position.set(heart.x + 0.5, heart.y + 1, heart.z + 0.5);
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.1, 0.22), this.world.growthMaterials.stem);
    stem.position.y = 0.55;
    const bud = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.55), this.world.growthMaterials.bud);
    bud.position.y = 1.2;
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), new THREE.MeshBasicMaterial({ color: '#ffd7e2' }));
    glow.position.y = 1.6;
    group.add(stem, bud, glow);
    this.scene.add(group);
    this.heartSprout = group;
  }

  feedHeart() {
    if (this.heartSprout) {
      this.scene.remove(this.heartSprout);
      this.heartSprout = null;
    }
    this.player.sunspores -= HEART_FEED;
    this.world.bloomHeart();
    const heart = this.world.heart;
    for (let i = 0; i < 5; i += 1) {
      this.particles.sparkle(
        heart.x + 0.5 + (Math.random() - 0.5) * 5,
        heart.y + 2 + Math.random() * 6,
        heart.z + 0.5 + (Math.random() - 0.5) * 5,
        new THREE.Color(i % 2 ? '#ffd7e2' : '#c9f39a'),
        10,
      );
    }
    this.audio.bloom();
    this.won = true;
    this.state = 'won';
    this.winTimer = 1.7;
    this.input.setEnabled(false);
    this.ui.update(this.hudState(), 0);
  }

  lose(reason) {
    this.state = 'over';
    this.input.setEnabled(false);
    this.audio.wither();
    this.ui.showEnd('lose', this.stats(reason));
  }

  update(dt) {
    if (this.state === 'play' && !this.frozen) {
      this.player.update(dt, this.input);
      const events = this.growth.update(dt);
      for (const plant of events.grew) {
        this.particles.sparkle(plant.x + 0.5, plant.y + 1.2, plant.z + 0.5, new THREE.Color('#b6f39a'), 5);
        this.audio.grow();
      }
      for (const plant of events.matured) {
        this.particles.sparkle(plant.x + 0.5, plant.y + 2, plant.z + 0.5, new THREE.Color('#e7d8bd'), 10);
        this.ui.toast('A seed grew into cloudwood — cut it for blocks', 2.2);
      }
      if (events.matured.length > 0) this.audio.harvest();

      // Held mouse buttons repeat, so bridging and digging feel continuous.
      this.holdMine -= dt;
      this.holdPlace -= dt;
      if (this.mouseDown.left && this.holdMine <= 0) {
        this.mine();
        this.holdMine = 0.24;
      }
      if (this.mouseDown.right && this.holdPlace <= 0) {
        this.place();
        this.holdPlace = 0.2;
      }

      // Falling out of the world costs a life.
      if (this.player.isFalling()) {
        const lives = this.player.fall();
        this.ui.flash();
        this.audio.hurt();
        this.particles.burst(this.player.position.x, this.player.position.y + 1, this.player.position.z, new THREE.Color('#ffb3c1'), 14);
        if (lives <= 0) {
          this.lose('fall');
        } else {
          this.player.respawn();
          this.ui.toast(`The void caught you — ${lives} ${lives === 1 ? 'life' : 'lives'} left`, 3);
        }
      }

      // The dusk clock.
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        this.lose('dusk');
      }
      this.ui.update(this.hudState(), dt);
    } else if (this.state === 'won') {
      this.player.syncCamera(0);
      this.winTimer -= dt;
      if (this.winTimer <= 0 && this.ui.el.end.classList.contains('hidden')) {
        this.ui.showEnd('win', this.stats('win'));
      }
    }

    // Sky, particles and the target highlight always animate.
    const dusk = Math.min(1, Math.max(0, (1 - this.timeLeft / this.dayLength - 0.35) / 0.65));
    this.sky.update(dt, this.state === 'over' ? 1 : dusk);
    this.audio.setTension(dusk);
    this.particles.update(dt);

    if (this.frozen) this.player.syncCamera(0);

    if (this.state === 'play' && !this.frozen) {
      const hit = this.world.raycast(this.player.eyePosition(), this.player.lookDirection(), PLAYER.reach);
      this.highlight.visible = !!hit;
      if (hit) this.highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    } else {
      this.highlight.visible = false;
    }
    this.world.update();
    this.camera.updateMatrixWorld();
  }

  /** One simulation + render step. Called from rAF, the watchdog, or a test tick. */
  step(dtOverride) {
    this.lastStepAt = performance.now();
    const dt = dtOverride ?? Math.min(0.05, this.clock.getDelta());
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.frames += 1;
    if (this.shotMode && !this.shotReadyDone && this.frames >= 3) {
      this.shotReadyDone = true;
      window.__shotReady = true;
    }
  }

  startLoop() {
    this.lastStepAt = performance.now();
    this.renderer.setAnimationLoop(() => this.step());
    // Headless and background tabs can throttle requestAnimationFrame to a stop;
    // this watchdog keeps the world (and screenshots) advancing either way.
    setInterval(() => {
      if (performance.now() - this.lastStepAt > 140) this.step();
    }, 80);
  }

  /** Automation surface used by tools/playtest.mjs; harmless for players. */
  api() {
    return {
      start: () => this.start(),
      seed,
      state: () => this.state,
      snapshot: () => ({
        state: this.state,
        lives: this.player.lives,
        sunspores: this.sunsporesCollected,
        held: this.player.sunspores,
        seeds: this.player.seeds,
        dew: this.player.dew,
        plants: this.growth.count(),
        heartPlanted: this.world.heart.planted,
        heartBloomed: this.world.heart.bloomed,
        mined: this.player.mined,
        placed: this.player.placed,
        timeLeft: this.timeLeft,
        position: { x: this.player.position.x, y: this.player.position.y, z: this.player.position.z },
        shot: this.shotMode,
      }),
      teleport: (x, y, z, yaw = 0, pitch = 0) => {
        this.player.position.set(x, y, z);
        this.player.velocity.set(0, 0, 0);
        this.player.yaw = yaw;
        this.player.pitch = pitch;
      },
      setTimeLeft: (v) => {
        this.timeLeft = v;
      },
      give: (kind, amount) => this.player.addBlock(kind, amount),
      giveSunspores: (n) => {
        this.player.sunspores = n;
        this.sunsporesCollected = Math.min(SUNSPORE_GOAL, n);
      },
      mine: () => this.mine(),
      place: () => this.place(),
      interact: () => this.interact(),
      water: () => this.water(),
      select: (slot) => {
        this.player.selected = slot;
      },
      heart: () => ({ ...this.world.heart }),
      surfaceY: (x, z) => this.world.surfaceY(Math.round(x), Math.round(z)),
      findBlock: (kind) => {
        const w = this.world;
        for (let y = 70; y >= 0; y -= 1) {
          for (let z = -40; z <= 74; z += 1) {
            for (let x = -62; x <= 82; x += 1) {
              if (w.get(x, y, z) === kind) return { x, y, z };
            }
          }
        }
        return null;
      },
      setDew: (n) => {
        this.player.dew = n;
      },
      plantAt: (x, y, z) => {
        const p = this.growth.plant(x, y, z);
        return p ? true : false;
      },
      bloomHeart: () => this.feedHeart(),
      advance: (seconds = 0.5, dt = 0.1) => {
        const steps = Math.max(1, Math.round(seconds / dt));
        for (let i = 0; i < steps; i += 1) this.step(dt);
        return this.frames;
      },
    };
  }
}

window.addEventListener('error', (event) => {
  window.__bootError = event.message;
});

const game = new Game();
window.__game = game.api();
if (shotName) {
  const applied = applyShot(game, shotName);
  if (applied) {
    game.state = applied === 'title' ? 'title' : applied === 'win' ? 'won' : 'play';
    game.input.setEnabled(false);
    if (applied === 'title') game.ui.showTitle();
    else game.ui.hideTitle();
  }
}
window.__verdant = game;
