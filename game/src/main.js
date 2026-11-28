// Verdant Drift — seedgrowth voxel sky-garden.
// Boots the renderer, builds a seeded chain of islands and runs the loop:
// mine, plant, water, grow, bridge, gather sunspores, bloom the Heart Tree before dusk.

import * as THREE from 'three';
import {
  CONFIG, SEED_DEFAULT, HOTBAR, PALETTE, DUSK_START,
} from './config.js';
import { BLOCK, KINDS, VoxelRenderer } from './blocks.js';
import { World, raycastVoxel } from './world.js';
import { Player } from './player.js';
import { Input } from './input.js';
import { Growth } from './growth.js';
import { Sky } from './sky.js';
import { GameAudio } from './audio.js';
import { Particles } from './particles.js';
import { GameUI } from './ui.js';
import { applyShot } from './shots.js';

const MINE_TABLE = {
  [BLOCK.LOAM]: { kind: 'loam', count: 1, seed: 0.42 },
  [BLOCK.MOSSROCK]: { kind: 'loam', count: 1, seed: 0.24 },
  [BLOCK.BLOOMSTONE]: { kind: 'bloomstone', count: 1, seed: 0.3 },
  [BLOCK.GLOWCAP]: { kind: 'glowcap', count: 1, seed: 0.18, dew: true },
  [BLOCK.CLOUDWOOD]: { kind: 'cloudwood', count: 1, seed: 0.24 },
  [BLOCK.LEAFBLOOM]: { kind: 'leafbloom', count: 1, seed: 0.2 },
  [BLOCK.SKYSTONE]: { kind: null, count: 0, seed: 0 },
};

const ORIGIN = new THREE.Vector3();
const LOOK = new THREE.Vector3();

class Game {
  constructor() {
    this.params = new URLSearchParams(location.search);
    this.seed = Number(this.params.get('seed')) || SEED_DEFAULT;
    this.shotMode = this.params.get('shot') || '';
    this.state = 'title';
    this.time = 0;
    this.frames = 0;
    this.shake = 0;
    this.rebuildTimer = 0;
    this.hadLock = false;
    this.heartBloom = 0;
    this.heartGroup = null;
    this.heartGlow = null;
    this.heartLight = null;
    this.lastHint = '';
    this.hintCooldown = 0;
    this.messageCooldown = 0;
    this.harvests = 0;
    this.plantedSeeds = 0;
    this.deaths = 0;
    this.audio = new GameAudio();

    this.setupRenderer();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 600);
    this.sky = new Sky(this.scene);
    this.particles = new Particles(this.scene);
    this.ui = new GameUI();
    this.voxels = new VoxelRenderer(this.scene);

    this.bindUi();
    this.bindInput();
    this.newRun();

    window.addEventListener('resize', () => this.onResize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.pause();
    });

    this.clock = new THREE.Clock();
    this.exposeDebugApi();
    this.animate();

    if (this.shotMode) {
      applyShot(this, this.shotMode);
    } else {
      this.ui.showTitle();
      this.ui.setLoading(true);
    }
  }

  setupRenderer() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.id = 'game-canvas';
    this.renderer.domElement.tabIndex = 0;
    document.getElementById('app').appendChild(this.renderer.domElement);
  }

  bindUi() {
    document.getElementById('start-btn')?.addEventListener('click', () => this.start());
    document.getElementById('resume-btn')?.addEventListener('click', () => this.resume());
    document.getElementById('pause-btn')?.addEventListener('click', () => this.pause());
    document.getElementById('mute-btn')?.addEventListener('click', (e) => {
      const next = !this.audio.muted;
      this.audio.setMuted(next);
      e.currentTarget.textContent = next ? 'Sound off' : 'Sound on';
      e.currentTarget.blur();
    });
    for (const id of ['win-restart', 'wither-restart']) {
      document.getElementById(id)?.addEventListener('click', () => this.restart());
    }
    this.renderer.domElement.addEventListener('click', () => {
      if (this.state === 'playing' && !this.shotMode && !this.input.locked) this.input.requestLock();
    });
  }

  bindInput() {
    this.input = new Input(this.renderer.domElement, {
      onLook: (dx, dy) => {
        if (this.state === 'playing' && !this.shotMode) this.player.look(dx, dy);
      },
      onBreak: () => {
        if (this.state !== 'playing' || this.shotMode) return;
        if (this.breakCooldown > 0) return;
        this.tryBreak();
      },
      onPlace: () => {
        if (this.state !== 'playing' || this.shotMode) return;
        if (this.placeCooldown > 0) return;
        this.tryPlace();
      },
      onPlant: () => {
        if (this.state === 'playing' && !this.shotMode) this.tryPlant();
      },
      onWater: () => {
        if (this.state === 'playing' && !this.shotMode) this.tryWater();
      },
      onSelect: (i) => {
        if (this.state !== 'playing') return;
        this.selected = Math.max(0, Math.min(HOTBAR.length - 1, i));
        this.refreshHotbar();
      },
      onRestart: () => {
        if (!this.shotMode) this.restart();
      },
      onPause: () => {
        if (this.shotMode) return;
        if (this.state === 'playing') this.pause();
        else if (this.state === 'paused') this.resume();
      },
      onLockChange: (locked) => {
        if (locked) {
          this.hadLock = true;
        } else if (this.hadLock && this.state === 'playing' && !this.shotMode) {
          this.pause();
        }
      },
    });
  }

  // ---- run lifecycle -------------------------------------------------------

  newRun() {
    this.growth?.dispose();
    if (this.heartGroup) {
      this.scene.remove(this.heartGroup);
      this.heartGroup = null;
    }
    if (this.heartLight) {
      this.scene.remove(this.heartLight);
      this.heartLight = null;
    }
    this.world = new World(this.seed);
    this.player = new Player(this.camera, this.world);
    this.growth = new Growth(this.scene, this.world, {
      onStage: (p) => {
        this.particles.sparkle(p.x + 0.5, p.y + 0.4, p.z + 0.5, 0xbdffb0, 8);
        this.audio.grow();
        if (p.stage === 2) this.ui.toast(`${KINDS[p.kind].label} ready to harvest`);
      },
      onHarvest: (p) => this.harvestYield(p),
    });
    this.voxels.rebuild(this.world);
    this.voxels.syncSpores(this.world, 0);

    this.inventory = { ...CONFIG.startInventory };
    this.seeds = { ...CONFIG.startSeeds };
    this.dew = CONFIG.dewStart;
    this.selected = 1;
    this.sunspores = 0;
    this.heartPlanted = false;
    this.heartFed = 0;
    this.heartBloom = 0;
    this.lives = CONFIG.lives;
    this.timeLeft = CONFIG.dayLength;
    this.elapsed = 0;
    this.blocksPlaced = 0;
    this.blocksMined = 0;
    this.harvests = 0;
    this.plantedSeeds = 0;
    this.deaths = 0;
    this.breakCooldown = 0;
    this.placeCooldown = 0;
    this.shake = 0;
    this.introShown = false;
    this.state = 'title';
    this.ui.setDusk(0);
    this.refreshHud();
  }

  start() {
    if (this.shotMode) {
      this.state = 'playing';
      this.ui.showPlaying();
      return;
    }
    this.audio.ensure();
    this.state = 'playing';
    this.ui.showPlaying();
    this.ui.setLoading(true);
    this.input.requestLock();
    if (!this.introShown) {
      this.introShown = true;
      this.ui.toast('Mine loam for seeds • E to plant • bridge east to the heartstone', 5200);
    }
    this.refreshHud();
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.ui.showPause();
    this.input.releaseAll();
    this.input.exitLock();
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.ui.hidePause();
    this.audio.ensure();
    if (!this.shotMode) this.input.requestLock();
  }

  restart() {
    this.audio.ensure();
    this.newRun();
    this.state = 'playing';
    this.ui.showPlaying();
    this.ui.hidePause();
    this.heartBloom = 0;
    this.ui.toast('A new drift begins. Grow the Heart Tree before dusk.', 3600);
    this.refreshHud();
    if (!this.shotMode) this.input.requestLock();
  }

  win() {
    if (this.state === 'won') return;
    this.state = 'won';
    this.heartBloom = 0;
    this.input.releaseAll();
    this.input.exitLock();
    this.audio.win();
    this.buildHeartTree(true);
    this.particles.spawn(this.world.heart.x + 0.5, this.world.heart.y + 4, this.world.heart.z + 0.5,
      0xff9bd1, { count: 60, speed: 5, up: 4, life: 2.4, spread: 2.5 });
    this.ui.showWin(this.statsHtml());
  }

  wither(reason) {
    if (this.state === 'wither' || this.state === 'won') return;
    this.state = 'wither';
    this.input.releaseAll();
    this.input.exitLock();
    this.audio.lose();
    this.ui.showWither(reason, this.statsHtml());
  }

  score() {
    const timeBonus = Math.round(Math.max(0, this.timeLeft) * 4);
    const sporeBonus = this.sunspores * 40;
    const lifeBonus = this.lives * 400;
    const buildBonus = this.blocksPlaced * 6 + this.harvests * 12;
    return timeBonus + sporeBonus + lifeBonus + buildBonus;
  }

  statsHtml() {
    const m = Math.floor(Math.max(0, this.timeLeft) / 60);
    const s = Math.floor(Math.max(0, this.timeLeft) % 60).toString().padStart(2, '0');
    const rows = [
      ['Time left', `${m}:${s}`],
      ['Lives', `${this.lives} / ${CONFIG.lives}`],
      ['Sunspores', `${this.sunspores} / ${CONFIG.sunsporeTotal}`],
      ['Blocks placed', this.blocksPlaced],
      ['Harvests', this.harvests],
      ['Score', this.score()],
    ];
    return rows.map(([k, v]) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`).join('');
  }

  // ---- aiming & actions ----------------------------------------------------

  aim() {
    const eye = this.player.eyePosition(ORIGIN);
    const dir = this.player.direction().clone();
    const hit = raycastVoxel(this.world, eye, dir, CONFIG.reach);
    const plant = this.growth.pickPlant(eye, dir, CONFIG.reach);
    const plantDist = plant ? eye.distanceTo(new THREE.Vector3(plant.x + 0.5, plant.y + 0.5, plant.z + 0.5)) : Infinity;
    if (plant && (!hit || plantDist < hit.distance)) {
      return { type: 'plant', plant, hit: null };
    }
    if (hit) return { type: 'block', hit, plant: null };
    return null;
  }

  tryBreak() {
    const aim = this.aim();
    this.breakCooldown = CONFIG.breakCooldown;
    if (!aim) return;
    if (aim.type === 'plant') {
      const p = aim.plant;
      if (p.stage < 2) {
        this.say('That seedling needs more time — water it with Q.');
        this.audio.deny();
        return;
      }
      this.growth.harvest(p);
      return;
    }
    this.mineBlock(aim.hit);
  }

  mineBlock(hit) {
    const { x, y, z, block } = hit;
    if (block === BLOCK.HEARTWOOD) {
      this.say('Heartwood holds fast — the tree must be grown, not mined.');
      this.audio.deny();
      return false;
    }
    if (block === BLOCK.SKYSTONE) {
      this.world.set(x, y, z, BLOCK.AIR);
      this.voxels.markDirty();
      this.particles.burstBlock(x, y, z, 0x7689b8);
      this.audio.dig('mossrock');
      this.blocksMined += 1;
      this.say('Skystone crumbles to dust.');
      return true;
    }
    const table = MINE_TABLE[block];
    if (!table) return false;

    // Glowcaps release their sunspore before the block is removed.
    let spore = false;
    if (block === BLOCK.GLOWCAP) {
      spore = this.world.takeSunspore(x, y, z);
      if (table.dew) {
        this.dew += CONFIG.dewPerGlowcap;
        this.ui.toast(`+${CONFIG.dewPerGlowcap} dew  (Q waters a seedling)`, 2000);
      }
    }

    this.world.set(x, y, z, BLOCK.AIR);
    this.voxels.markDirty();
    const def = KINDS[table.kind] || KINDS.loam;
    this.particles.burstBlock(x, y, z, new THREE.Color(def.top).getHex());
    this.audio.dig(KINDS[table.kind]?.label?.toLowerCase() || 'loam');
    this.blocksMined += 1;

    if (table.kind) this.inventory[table.kind] = (this.inventory[table.kind] || 0) + table.count;
    if (table.seed && table.kind && Math.random() < table.seed) {
      this.seeds[table.kind] = (this.seeds[table.kind] || 0) + 1;
      this.ui.toast(`Found a ${KINDS[table.kind].label} seed`, 1600);
    }
    if (spore) this.collectSunspore(x, y, z);
    this.refreshHotbar();
    this.updateAimHint();
    return true;
  }

  tryPlace() {
    const aim = this.aim();
    this.placeCooldown = CONFIG.placeCooldown;
    if (!aim || aim.type !== 'block') return false;
    const kind = HOTBAR[this.selected];
    if ((this.inventory[kind] || 0) <= 0) {
      this.say(`No ${KINDS[kind].label} left — grow more or mine for it.`);
      this.audio.deny();
      return false;
    }
    const { hit } = aim;
    const x = hit.x + hit.normal[0];
    const y = hit.y + hit.normal[1];
    const z = hit.z + hit.normal[2];
    if (this.world.solid(x, y, z)) return false;
    if (this.growth.byKey.has(`${x},${y},${z}`)) {
      this.say('A seedling is growing there.');
      return false;
    }
    if (this.player.wouldTrap(x, y, z)) {
      this.say('You are standing there.');
      return false;
    }
    this.world.set(x, y, z, KINDS[kind].id);
    this.inventory[kind] -= 1;
    this.blocksPlaced += 1;
    this.voxels.markDirty();
    this.particles.spawn(x + 0.5, y + 0.3, z + 0.5, new THREE.Color(KINDS[kind].top).getHex(), {
      count: 7, speed: 1.4, up: 0.7, life: 0.5, spread: 0.7,
    });
    this.audio.place();
    this.refreshHotbar();
    return true;
  }

  tryPlant() {
    if (this.state !== 'playing') return;
    const aim = this.aim();
    if (!aim) {
      this.say('Look at loam (or the heartstone) to plant.');
      return;
    }
    if (aim.type === 'plant') {
      this.say('Something is already growing there.');
      return;
    }
    const { hit } = aim;
    const h = this.world.heart;
    if (h && hit.block === BLOCK.HEARTWOOD
      && Math.hypot(hit.x - h.x, hit.y - h.y, hit.z - h.z) < 2.5) {
      this.plantHeartseed();
      return;
    }
    if (hit.block !== BLOCK.LOAM) {
      this.say('Seeds only take root in loam.');
      this.audio.deny();
      return;
    }
    const kind = HOTBAR[this.selected];
    if ((this.seeds[kind] || 0) <= 0) {
      this.say(`No ${KINDS[kind].label} seeds — mine ${KINDS[kind].label.toLowerCase()} to find some.`);
      this.audio.deny();
      return;
    }
    const x = hit.x;
    const y = hit.y + 1;
    const z = hit.z;
    if (!this.growth.canPlantAt(x, y, z)) {
      this.say('No room for a seed there.');
      return;
    }
    this.growth.plant(kind, x, y, z);
    this.seeds[kind] -= 1;
    this.plantedSeeds += 1;
    this.audio.plant();
    this.particles.sparkle(x + 0.5, y, z + 0.5, 0xc8ffb8, 9);
    this.ui.toast(`${KINDS[kind].label} seed planted — water with Q to halve its time`, 2400);
    this.refreshHotbar();
  }

  tryWater() {
    const aim = this.aim();
    const p = aim?.plant || this.growth.pickPlant(this.player.eyePosition(ORIGIN), this.player.direction(), 5);
    if (!p) {
      this.say('Look at a seedling to water it.');
      return;
    }
    if (p.stage >= 2) {
      this.say('That plant is fully grown — harvest it with left-click.');
      return;
    }
    if (this.dew <= 0) {
      this.say('No dew left — mine glowcaps for dew.');
      this.audio.deny();
      return;
    }
    if (this.growth.water(p)) {
      this.dew -= 1;
      this.audio.water();
      this.particles.sparkle(p.x + 0.5, p.y + 0.3, p.z + 0.5, 0x8fe8ff, 14);
      this.ui.setDew(this.dew);
      this.ui.toast('Dew soaks in — growth time halved', 1600);
    }
  }

  harvestYield(p) {
    const reward = CONFIG.harvest[p.kind] || { blocks: 2, seedChance: 0.3 };
    this.inventory[p.kind] = (this.inventory[p.kind] || 0) + reward.blocks;
    let seed = false;
    if (Math.random() < reward.seedChance) {
      this.seeds[p.kind] = (this.seeds[p.kind] || 0) + 1;
      seed = true;
    }
    this.harvests += 1;
    this.audio.harvest();
    this.particles.spawn(p.x + 0.5, p.y + 0.6, p.z + 0.5,
      new THREE.Color(KINDS[p.kind].accent).getHex(),
      { count: 18, speed: 2.6, up: 2, life: 0.9, spread: 1 });
    this.ui.toast(`Harvested +${reward.blocks} ${KINDS[p.kind].label}${seed ? ' and a seed' : ''}`, 2000);
    this.refreshHotbar();
    return { blocks: reward.blocks, seed };
  }

  collectSunspore(x, y, z) {
    if (this.sunspores >= CONFIG.sunsporeTotal) return;
    this.sunspores += 1;
    this.particles.sparkle(x + 0.5, y + 0.9, z + 0.5, 0xa9ffe0, 22);
    this.audio.collect();
    if (this.heartPlanted && this.heartFed < CONFIG.heartFeed) {
      this.heartFed += 1;
      this.buildHeartTree(false);
      this.ui.toast(`Sunspore fed to the Heart Tree — ${this.heartFed} / ${CONFIG.heartFeed}`, 2200);
      if (this.heartFed >= CONFIG.heartFeed) this.win();
    } else if (!this.heartPlanted) {
      this.ui.toast(`Sunspore collected — ${this.sunspores} / ${CONFIG.sunsporeTotal}`, 1800);
    }
    this.refreshHud();
  }

  plantHeartseed() {
    if (this.heartPlanted) {
      this.say('The Heartseed is already planted.');
      return;
    }
    this.heartPlanted = true;
    this.heartFed = Math.min(this.sunspores, CONFIG.heartFeed);
    this.audio.heart();
    this.buildHeartTree(false);
    this.particles.sparkle(this.world.heart.x + 0.5, this.world.heart.y, this.world.heart.z + 0.5, 0xff9bd1, 30);
    this.ui.toast(
      this.heartFed >= CONFIG.heartFeed
        ? 'The Heartseed drinks — the tree blooms!'
        : `Heartseed planted — feed it ${CONFIG.heartFeed} sunspores (${this.heartFed}/${CONFIG.heartFeed})`,
      4000,
    );
    this.refreshHud();
    if (this.heartFed >= CONFIG.heartFeed) this.win();
  }

  buildHeartTree(bloomed) {
    if (!this.world.heart) return;
    const h = this.world.heart;
    this.heartGlow = null;
    if (this.heartGroup) {
      this.scene.remove(this.heartGroup);
      this.heartGroup = null;
    }
    const group = new THREE.Group();
    group.position.set(h.x + 0.5, h.y + 1, h.z + 0.5);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0xb2668f, emissive: 0x2a0a1c });
    const leafMat = new THREE.MeshLambertMaterial({
      color: bloomed ? 0xffb0d8 : 0x8fd6a0,
      emissive: bloomed ? 0x5a1638 : 0x0d2a14,
      emissiveIntensity: bloomed ? 1 : 0.4,
    });
    const fed = this.heartFed;
    const height = bloomed ? 7 : 1.2 + fed * 0.55;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.42, height, 6), trunkMat);
    trunk.position.y = height / 2;
    group.add(trunk);
    const crownSize = bloomed ? 3.2 : 0.7 + fed * 0.24;
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(crownSize, 1), leafMat);
    crown.position.y = height + crownSize * 0.45;
    group.add(crown);
    if (bloomed) {
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2;
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6, 0), leafMat);
        puff.position.set(Math.cos(a) * 2.4, height + 0.8 + Math.sin(a * 2) * 0.9, Math.sin(a) * 2.4);
        group.add(puff);
      }
      const halo = new THREE.Mesh(
        new THREE.IcosahedronGeometry(crownSize + 0.7, 1),
        new THREE.MeshBasicMaterial({ color: 0xffc2e0, transparent: true, opacity: 0.18 }),
      );
      halo.position.y = height + crownSize * 0.45;
      group.add(halo);
      this.heartGlow = halo;
    }
    if (!this.heartLight) {
      this.heartLight = new THREE.PointLight(0xff9bd1, bloomed ? 2.2 : 0.8, bloomed ? 26 : 9);
      this.heartLight.position.set(h.x + 0.5, h.y + (bloomed ? 6 : 2), h.z + 0.5);
      this.scene.add(this.heartLight);
    } else {
      this.heartLight.intensity = bloomed ? 2.2 : 0.5 + fed * 0.12;
    }
    this.heartGroup = group;
    this.scene.add(group);
  }

  loseLife(cause) {
    if (this.state !== 'playing') return;
    this.lives -= 1;
    this.deaths += 1;
    this.audio.fall();
    this.shake = 0.5;
    this.refreshHud();
    if (this.lives <= 0) {
      this.wither(cause === 'fall'
        ? 'You slipped into the drift once too often.'
        : 'Dusk has swallowed the islands.');
      return;
    }
    this.player.respawn(this.world.spawn);
    this.ui.toast(`You fell into the drift — ${this.lives} ${this.lives === 1 ? 'life' : 'lives'} left`, 3000);
  }

  say(text) {
    if (this.time < this.messageCooldown) return;
    this.messageCooldown = this.time + 0.9;
    this.ui.toast(text, 2200);
  }

  // ---- per-frame -----------------------------------------------------------

  updatePlaying(dt) {
    this.player.update(dt, this.input.move);
    this.growth.update(dt);
    this.elapsed += dt;
    this.timeLeft = Math.max(0, this.timeLeft - dt);

    this.breakCooldown = Math.max(0, this.breakCooldown - dt);
    this.placeCooldown = Math.max(0, this.placeCooldown - dt);
    if (this.input.held.left && this.breakCooldown <= 0) this.tryBreak();
    if (this.input.held.right && this.placeCooldown <= 0) this.tryPlace();

    if (this.player.position.y < CONFIG.voidY) this.loseLife('fall');
    if (this.timeLeft <= 0) this.wither('Dusk has swallowed the islands before the Heart Tree could bloom.');

    this.hintCooldown -= dt;
    if (this.hintCooldown <= 0) {
      this.hintCooldown = 0.25;
      this.updateAimHint();
    }
    this.updateHud();
  }

  updateAimHint() {
    if (this.state !== 'playing') {
      this.lastHint = '';
      this.ui.hint('');
      return;
    }
    const aim = this.aim();
    let hint = '';
    let highlight = null;
    if (aim?.type === 'plant') {
      hint = aim.plant.stage >= 2
        ? 'Left-click harvest • Q water'
        : 'Growing… Q waters with dew';
    } else if (aim?.type === 'block') {
      highlight = aim.hit;
      const h = this.world.heart;
      if (h && aim.hit.block === BLOCK.HEARTWOOD
        && Math.hypot(aim.hit.x - h.x, aim.hit.y - h.y, aim.hit.z - h.z) < 2.5) {
        hint = this.heartPlanted ? 'The Heartseed is planted' : 'E — plant the Heartseed';
      } else if (aim.hit.block === BLOCK.LOAM) {
        hint = `E — plant ${KINDS[HOTBAR[this.selected]].label.toLowerCase()} seed`;
      } else if (aim.hit.block === BLOCK.GLOWCAP) {
        hint = 'Left-click — harvest sunspore + dew';
      }
    }
    this.voxels.setHighlight(highlight);
    if (hint !== this.lastHint) {
      this.lastHint = hint;
      this.ui.hint(hint);
    }
  }

  updateHud() {
    this.ui.setTimer(this.timeLeft, CONFIG.dayLength);
    this.ui.setDusk(this.elapsed / CONFIG.dayLength);
  }

  refreshHud() {
    this.ui.setSpores(this.sunspores);
    this.ui.setLives(this.lives);
    this.ui.setTimer(this.timeLeft, CONFIG.dayLength);
    this.ui.setHeart(this.heartPlanted, this.heartFed);
    this.ui.setDew(this.dew);
    this.refreshHotbar();
    this.ui.setGoal(this.heartPlanted
      ? `Feed the Heart Tree ${CONFIG.heartFeed} sunspores — ${Math.min(this.heartFed, CONFIG.heartFeed)}/${CONFIG.heartFeed}`
      : 'Grow the Heart Tree before dusk');
  }

  refreshHotbar() {
    this.ui.setHotbar(this.selected, this.inventory, this.seeds);
  }

  updateShake(dt) {
    if (this.shake <= 0) return;
    this.shake = Math.max(0, this.shake - dt);
    const amount = this.shake * 0.35;
    this.camera.position.x += (Math.random() - 0.5) * amount;
    this.camera.position.y += (Math.random() - 0.5) * amount;
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const dt = Math.min(0.05, this.clock.getDelta() || 0.016);
    this.time += dt;
    this.frames += 1;

    if (this.state === 'playing' && !this.shotMode) this.updatePlaying(dt);

    if (this.voxels.dirty) {
      this.rebuildTimer += dt;
      if (this.rebuildTimer > 0.05) {
        this.voxels.rebuild(this.world);
        this.rebuildTimer = 0;
      }
    }

    this.sky.update(this.elapsed / CONFIG.dayLength, this.time);
    this.particles.update(dt);
    this.voxels.syncSpores(this.world, this.time);

    if (this.heartGlow) {
      const pulse = 1 + Math.sin(this.time * 2.4) * 0.06;
      this.heartGlow.scale.setScalar(pulse);
    }

    if (this.shotMode) this.applyShotCamera();
    this.updateShake(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.frames === 3) this.ui.setLoading(true);
    if (this.shotMode && this.frames >= 8 && !window.__shotReady) {
      window.__shotReady = true;
    }
  }

  applyShotCamera() {
    const pose = this.shotPose;
    if (!pose) return;
    this.camera.position.copy(pose.position);
    this.camera.lookAt(pose.target);
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  // ---- test & screenshot hooks --------------------------------------------

  snapshot() {
    return {
      state: this.state,
      seed: this.seed,
      lives: this.lives,
      sunspores: this.sunspores,
      heartPlanted: this.heartPlanted,
      heartFed: this.heartFed,
      timeLeft: this.timeLeft,
      dew: this.dew,
      selected: this.selected,
      plantedSeeds: this.plantedSeeds,
      harvests: this.harvests,
      blocksPlaced: this.blocksPlaced,
      blocksMined: this.blocksMined,
      plants: this.growth.plants.length,
      stages: this.growth.stageCounts(),
      inventory: { ...this.inventory },
      seeds: { ...this.seeds },
      position: this.player.position.toArray(),
      combination: this.world.data.size,
      score: this.score(),
    };
  }

  exposeDebugApi() {
    const game = this;
    window.__game = {
      get state() { return game.state; },
      snapshot: () => game.snapshot(),
      config: CONFIG,
      world: () => game.world,
      player: () => game.player,
      growth: () => game.growth,
      ui: game.ui,
      start: () => game.start(),
      restart: () => game.restart(),
      pause: () => game.pause(),
      resume: () => game.resume(),
      stats: () => ({ frames: game.frames, state: game.state, score: game.score() }),
      debug: {
        teleport(x, y, z) {
          game.player.position.set(x, y, z);
          game.player.velocity.set(0, 0, 0);
        },
        aimAt(x, y, z) {
          const eye = game.player.eyePosition(new THREE.Vector3());
          const dx = x - eye.x;
          const dy = y - eye.y;
          const dz = z - eye.z;
          game.player.yaw = Math.atan2(-dx, -dz);
          game.player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
          game.player.syncCamera(0);
        },
        setTime(seconds) {
          game.timeLeft = Math.max(0, seconds);
          game.elapsed = CONFIG.dayLength - game.timeLeft;
          game.refreshHud();
        },
        advance(seconds) {
          let left = seconds;
          while (left > 0) {
            const step = Math.min(0.05, left);
            game.updatePlaying(step);
            left -= step;
          }
        },
        give(kind, amount = 10) {
          game.inventory[kind] = (game.inventory[kind] || 0) + amount;
          game.refreshHotbar();
        },
        mineAt: (x, y, z) => game.mineBlock({ x, y, z, block: game.world.get(x, y, z), normal: [0, 1, 0] }),
        tryBreak: () => game.tryBreak(),
        tryPlace: () => game.tryPlace(),
        tryPlant: () => game.tryPlant(),
        tryWater: () => game.tryWater(),
        aimInfo() {
          const a = game.aim();
          if (!a) return null;
          if (a.type === 'plant') {
            return { type: 'plant', x: a.plant.x, y: a.plant.y, z: a.plant.z, stage: a.plant.stage };
          }
          return { type: 'block', hit: a.hit };
        },
        setSelected(i) {
          game.selected = i;
          game.refreshHotbar();
        },
        placeAt: (x, y, z, kind) => {
          const def = KINDS[kind];
          game.world.set(x, y, z, def.id);
          game.blocksPlaced += 1;
          game.voxels.markDirty();
        },
        setDew(n) {
          game.dew = n;
          game.ui.setDew(n);
        },
        sporeKeys: () => [...game.world.sunspores],
        plantAt(kind, x, y, z, ratio = 0) {
          const p = game.growth.plant(kind, x, y, z);
          if (!p) return null;
          if (ratio > 0) {
            p.t = p.total * ratio;
            p.stage = ratio >= 0.67 ? 2 : ratio >= 0.34 ? 1 : 0;
            game.growth.buildStage(p);
          }
          return { x: p.x, y: p.y, z: p.z, kind: p.kind };
        },
        press(code) {
          window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
          window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
        },
      },
    };
  }
}

// Boot after the DOM is ready so every HUD node exists.
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => new Game());
} else {
  new Game();
}
