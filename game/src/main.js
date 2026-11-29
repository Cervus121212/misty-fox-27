import * as THREE from '../vendor/three.min.js';
import { CONFIG } from './config.js';
import { World } from './world.js';
import { Player } from './player.js';
import { Input } from './input.js';
import { Growth } from './growth.js';
import { Sky } from './sky.js';
import { AudioSys } from './audio.js';
import { Particles } from './particles.js';
import { UI } from './ui.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, window.innerWidth/window.innerHeight, 0.1, 500);

let world, player, input, growth, sky, audio, particles, ui;
let mode = 'title';
let last = performance.now();
let seed = CONFIG.seed;

// parse url
const params = new URLSearchParams(location.search);
const shotParam = params.get('shot');
const seedParam = params.get('seed');
if (seedParam) seed = parseInt(seedParam) || seed;

function makeSystems(s) {
  world = new World(scene);
  world.generate(s);
  sky = new Sky(scene);
  audio = new AudioSys();
  particles = new Particles(scene);
  growth = new Growth(world, scene, audio, particles);
  growth.seeds = 5;
  player = new Player(camera, world);
  player.setSpawn(world.camp.x, world.camp.y, world.camp.z);
  player.pos.set(world.camp.x, world.camp.y, world.camp.z);
  input = new Input(canvas);
  ui = new UI();
  // clear old meshes? scene persists; rebuild fresh scene by reloading page is typical. For reset, remove? We'll just reuse scene and regenerate blocks; meshes updated.
}

// initial
makeSystems(seed);

const G = {};
function refreshG() {
  G.world = world; G.player = player; G.growth = growth; G.sky = sky; G.ui = ui; G.audio = audio; G.particles = particles;
  G.resetGame = resetGame; G.startGame = startGame; G.rebuildBlocks = () => world.rebuild(); G.setMode = setMode; G.getMode = () => mode;
  window.__game = G;
}
refreshG();

function setMode(m) { mode = m; G.getMode = () => mode; }
function getMode() { return mode; }

function resetGame(s) {
  const useSeed = (s !== undefined) ? s : seed;
  // remove particles groups? skip
  // regenerate world blocks
  world.generate(useSeed);
  sky.time = 0; sky.apply();
  // remove leftover growth meshes
  for (const p of growth.plants) { if (p.mesh) { scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose(); } }
  if (growth.heartseed && growth.heartseed.mesh) { scene.remove(growth.heartseed.mesh); growth.heartseed.mesh.geometry.dispose(); growth.heartseed.mesh.material.dispose(); }
  growth.seeds = 5; growth.spores = 0; growth.sunspores = 0; growth.plants = []; growth.heartseed = { planted:false, x:world.heartstone.x, y:world.heartstone.y, z:world.heartstone.z, fed:0, mesh:null };
  // remove growth meshes leftover: not tracked; ignore
  player.lives = CONFIG.lives;
  player.pos.set(world.camp.x, world.camp.y, world.camp.z);
  player.vel.set(0,0,0);
  setMode('title');
  ui.showTitle();
  refreshG();
}

function startGame() {
  setMode('play');
  ui.hideTitle();
  ui.hideOverlay();
  // pointer lock only if no shot param
  if (!shotParam) {
    try { canvas.requestPointerLock(); } catch(e){}
  }
}

// resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth/window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function update(dt) {
  if (mode === 'play') {
    // look
    const ld = input.getLookDelta();
    player.applyLook(ld.x, ld.y);
    player.update(dt, input, world);
    growth.update(dt);
    sky.update(dt);
    particles.update(dt);
    ui.updateHUD({ sunspores: growth.sunspores, seeds: growth.seeds, lives: player.lives, time: sky.time, dayLength: CONFIG.dayLength });

    // interactions
    if (input.consumeLeft()) {
      // break block in front
      breakBlock();
    }
    if (input.consumeRight()) {
      placeBlock();
    }
    if (input.consumePlant()) {
      plant();
    }
    if (input.consumeWater()) {
      growth.waterNearest(player.pos.x, player.pos.y+1, player.pos.z);
    }
    if (input.consumeRestart()) {
      resetGame(); startGame();
    }
    // dusk check
    if (sky.time >= CONFIG.dayLength) {
      setMode('lose');
      ui.showOverlay('Dusk Falls', 'The islands wither. Press R to restart.');
      audio.lose();
    }
    // lives check
    if (player.lives <= 0) {
      setMode('lose');
      ui.showOverlay('You Withered', 'Press R to restart.');
      audio.lose();
    }
    // win check
    if (growth.heartseed.planted && growth.heartseed.fed >= CONFIG.heartseedFeed) {
      setMode('win');
      ui.showOverlay('Heart Tree Blooms!', 'You grew the Heart Tree before dusk.');
      audio.win();
    }
  } else if (mode === 'title') {
    sky.update(dt*0.1);
    particles.update(dt);
  } else {
    // win/lose: restart
    if (input.consumeRestart()) {
      resetGame(seed); startGame();
    }
    sky.update(dt*0.1);
  }
}

function breakBlock() {
  // raycast from camera
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const origin = camera.position.clone();
  let hit = null;
  for (let i = 0; i < 6; i += 0.1) {
    const p = origin.clone().addScaledVector(dir, i);
    const x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z);
    if (world.get(x,y,z) !== 0) { hit = {x,y,z, type: world.get(x,y,z)}; break; }
  }
  if (!hit) return;
  if (!canBreak(hit.type)) return;
  // yield
  const yld = breakYield(hit.type);
  if (yld.seeds) growth.seeds += yld.seeds;
  if (yld.sunspore) growth.sunspores += yld.sunspore;
  world.set(hit.x,hit.y,hit.z,0);
  world.rebuild();
  audio.dig();
  particles.burst({x:hit.x+0.5,y:hit.y+0.5,z:hit.z+0.5}, 0x888888, 10);
  // grow spores? spores count not tracked separately; ignore
}

function placeBlock() {
  // place selected block? hotbar. For simplicity place loam if have? We'll place loam always (cost none)
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const origin = camera.position.clone();
  let prev = null;
  for (let i = 0; i < 6; i += 0.1) {
    const p = origin.clone().addScaledVector(dir, i);
    const x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z);
    if (world.get(x,y,z) !== 0) {
      // place at prev
      break;
    }
    prev = {x,y,z};
  }
  if (!prev) return;
  if (world.get(prev.x,prev.y,prev.z) !== 0) return;
  // don't place inside player
  world.set(prev.x,prev.y,prev.z, 1); // loam
  world.rebuild();
  audio.place();
}

function plant() {
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const origin = camera.position.clone();
  // find ground block in front
  let ground = null;
  for (let i = 0.5; i < 5; i += 0.2) {
    const p = origin.clone().addScaledVector(dir, i);
    const x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z);
    if (world.get(x,y,z) !== 0) { ground = {x,y,z}; break; }
  }
  if (ground) {
    const gx = ground.x, gz = ground.z, gy = ground.y + 1;
    if (world.get(gx,gy,gz) === 0) {
      // heartstone?
      if (world.get(ground.x,ground.y,ground.z) === 9) {
        growth.plantHeartseed();
      } else {
        growth.plantSeed(gx,gy,gz);
      }
    }
  }
}

// import canBreak/breakYield from blocks
import { canBreak, breakYield } from './blocks.js';

function runShot(name) {
  resetGame(seed);
  if (name === 'title') setMode('title'); else startGame();
  stageShot(name, G);
  // render sync 2 times
  renderer.render(scene, camera);
  renderer.render(scene, camera);
  setTimeout(() => { window.__shotReady = true; }, 300);
}

// init mode title
setMode('title');
ui.showTitle();

// expose
refreshG();

// if shot param, run shot after a tick
if (shotParam) {
  setTimeout(() => {
    runShot(shotParam);
  }, 50);
} else {
  // title
}

function loop(now) {
  const dt = Math.min(0.05, (now - last)/1000);
  last = now;
  update(dt);
  if (mode !== 'title' || true) renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
window.__shotReady = false;
