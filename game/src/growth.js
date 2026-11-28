// Seedgrowth: the only real source of building material. A seed planted on loam
// grows through three visible stages — sprout, sapling, full grown — and the full
// stage becomes solid blocks you can harvest. Dew halves the wait. The Heartseed
// planted on the heartstone is the win condition.
import * as THREE from "three";
import { B } from "./blocks.js";
import { HEARTSTONE, ISLANDS, SPORES_TO_FEED } from "./config.js";

const STAGE_TIME = {
  cloud: [0, 11, 24], // sprout at 0s, sapling at 11s, grown at 24s
  bloom: [0, 8, 18],
};

const PLANT_LABEL = { cloud: "cloudseed", bloom: "bloomseed" };

function buildSeedling(kind, stage, materials) {
  const group = new THREE.Group();
  const stemMat = materials.stem;
  const leafMat = kind === "bloom" ? materials.bloomLeaf : materials.leaf;
  const stemHeight = stage === 0 ? 0.55 : 1.28;
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.13, stemHeight, 0.13), stemMat);
  stem.position.y = stemHeight / 2;
  group.add(stem);

  const leafCount = stage === 0 ? 2 : stage === 1 ? 5 : 0;
  for (let i = 0; i < leafCount; i += 1) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.07, 0.28), leafMat);
    const a = (i / leafCount) * Math.PI * 2 + 0.4;
    leaf.position.set(Math.cos(a) * 0.24, stemHeight * (0.48 + 0.15 * (i % 2)), Math.sin(a) * 0.24);
    leaf.rotation.y = -a;
    leaf.rotation.z = 0.2;
    group.add(leaf);
  }

  if (stage === 1) {
    const bud = new THREE.Mesh(
      kind === "bloom" ? new THREE.OctahedronGeometry(0.23) : new THREE.IcosahedronGeometry(0.2, 0),
      kind === "bloom" ? materials.bud : materials.leafGlow,
    );
    bud.position.y = stemHeight + 0.2;
    bud.name = "seedling-bud";
    group.add(bud);
  }
  return group;
}

export class Growth {
  constructor(scene, world, audio, particles, hooks = {}) {
    this.scene = scene;
    this.world = world;
    this.audio = audio;
    this.particles = particles;
    this.hooks = hooks;
    this.plants = [];
    this.nextId = 1;
    this.group = new THREE.Group();
    this.group.name = "seedbeds";
    scene.add(this.group);

    this.materials = {
      stem: new THREE.MeshLambertMaterial({ color: 0x6f9a5a }),
      leaf: new THREE.MeshLambertMaterial({ color: 0x87c46d }),
      bloomLeaf: new THREE.MeshLambertMaterial({ color: 0xe0a1a8 }),
      leafGlow: new THREE.MeshLambertMaterial({ color: 0xbfe89a, emissive: 0x2c5a20, emissiveIntensity: 0.5 }),
      bud: new THREE.MeshLambertMaterial({ color: 0xffc9b8, emissive: 0x7a2c35, emissiveIntensity: 0.7 }),
    };

    this.heart = {
      planted: false,
      bloomed: false,
      stage: 0,
      group: new THREE.Group(),
      pulse: 0,
      orb: null,
      light: null,
    };
    this.heart.group.name = "heartstone-seedling";
    scene.add(this.heart.group);
    this.topY = ISLANDS[0].top;
  }

  seedCount(inventory, kind) {
    return inventory.seeds[kind] ?? 0;
  }

  // Plant on the top face of the loam block the player is looking at.
  plantAt(target, kind) {
    if (!target) return { ok: false, reason: "aim at a loam block to plant" };
    if (target.normal[1] !== 1) return { ok: false, reason: "plant seeds on the top of loam" };
    if (target.id !== B.LOAM) return { ok: false, reason: "seeds need loam soil" };
    const x = target.x + target.normal[0];
    const y = target.y + target.normal[1];
    const z = target.z + target.normal[2];
    if (this.world.get(x, y, z) !== 0) return { ok: false, reason: "that cell is not clear" };
    if (this.plantAtCell(x, y, z)) return { ok: false, reason: "something is already growing here" };
    return this.spawnPlant(kind, x, y, z);
  }

  plantAtCell(x, y, z) {
    return this.plants.find((p) => p.x === x && p.y === y && p.z === z && !p.done) ?? null;
  }

  spawnPlant(kind, x, y, z, startTime = 0) {
    const plant = {
      id: this.nextId,
      kind,
      x,
      y,
      z,
      time: Math.max(0, Math.min(startTime, STAGE_TIME[kind][2] - 0.01)),
      stage: 0,
      watered: false,
      done: false,
      group: new THREE.Group(),
    };
    this.nextId += 1;
    plant.group.position.set(x + 0.5, y, z + 0.5);
    plant.group.name = `plant-${PLANT_LABEL[kind]}-${plant.id}`;
    plant.stage = this.stageFor(kind, plant.time);
    this.group.add(plant.group);
    this.refreshPlant(plant);
    this.plants.push(plant);
    return { ok: true, plant };
  }

  stageFor(kind, time) {
    const marks = STAGE_TIME[kind];
    if (time >= marks[2]) return 2;
    if (time >= marks[1]) return 1;
    return 0;
  }

  refreshPlant(plant) {
    if (plant.done) return;
    for (const child of [...plant.group.children]) {
      plant.group.remove(child);
      child.geometry?.dispose();
    }
    const visual = buildSeedling(plant.kind, plant.stage, this.materials);
    plant.group.add(visual);
    if (plant.watered) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.24, 0.34, 16),
        new THREE.MeshBasicMaterial({ color: 0x8ff2d0, transparent: true, opacity: 0.5, side: THREE.DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      plant.group.add(ring);
    }
  }

  waterAt(eye, direction) {
    let best = null;
    let bestScore = 0.82;
    for (const plant of this.plants) {
      if (plant.done || plant.watered) continue;
      const to = new THREE.Vector3(plant.x + 0.5 - eye.x, plant.y + 0.6 - eye.y, plant.z + 0.5 - eye.z);
      const distance = to.length();
      if (distance > 5.2) continue;
      const dot = to.normalize().dot(direction);
      const score = dot - distance * 0.012;
      if (score > bestScore) {
        best = plant;
        bestScore = score;
      }
    }
    if (!best) return null;
    const marks = STAGE_TIME[best.kind];
    const remaining = marks[2] - best.time;
    best.time += remaining * 0.5;
    best.watered = true;
    this.refreshPlant(best);
    this.particles.emit({
      kind: "drip",
      x: best.x + 0.5,
      y: best.y + 0.9,
      z: best.z + 0.5,
      color: 0x9be8d8,
      count: 16,
      spread: 0.5,
      rise: 1.3,
    });
    return best;
  }

  update(dt, active) {
    if (!active) return;
    for (const plant of this.plants) {
      if (plant.done) continue;
      const rate = plant.watered ? 2 : 1;
      plant.time += dt * rate;
      const stage = this.stageFor(plant.kind, plant.time);
      if (stage > plant.stage) {
        plant.stage = stage;
        this.refreshPlant(plant);
        this.audio.growth(stage);
        this.particles.emit({
          kind: "spark",
          x: plant.x + 0.5,
          y: plant.y + (stage === 1 ? 1.0 : 0.7),
          z: plant.z + 0.5,
          color: plant.kind === "bloom" ? 0xffc9b8 : 0xa8f08a,
          count: 12,
          spread: 0.45,
          rise: 1.8,
        });
        this.hooks.onStage?.(plant, stage);
      }
      if (plant.time >= STAGE_TIME[plant.kind][2]) this.ripen(plant);
    }
    this.plants = this.plants.filter((p) => !p.done);

    if (this.heart.planted && !this.heart.bloomed) {
      this.heart.pulse += dt;
      if (this.heart.orb) {
        const bob = Math.sin(this.heart.pulse * 2.2) * 0.06;
        this.heart.orb.position.y = this.topY + 1.55 + bob;
        this.heart.orb.rotation.y += dt * 0.9;
      }
    }
    if (this.heart.bloomed && this.heart.orb) {
      this.heart.pulse += dt;
      const s = 1 + Math.sin(this.heart.pulse * 1.8) * 0.07;
      this.heart.orb.scale.setScalar(s);
      this.heart.orb.rotation.y += dt * 0.35;
    }
  }

  ripen(plant) {
    plant.done = true;
    this.group.remove(plant.group);
    const cells = [];
    if (plant.kind === "cloud") {
      const height = 3 + Math.floor((plant.id % 2));
      for (let i = 0; i < height; i += 1) {
        if (this.world.set(plant.x, plant.y + i, plant.z, B.CLOUDWOOD)) cells.push([plant.x, plant.y + i, plant.z]);
      }
      const crownY = plant.y + height;
      for (let dx = -2; dx <= 2; dx += 1) {
        for (let dz = -2; dz <= 2; dz += 1) {
          for (let dy = 0; dy <= 2; dy += 1) {
            if (Math.abs(dx) + Math.abs(dz) + Math.abs(dy - 1) > 3) continue;
            if (this.world.get(plant.x + dx, crownY + dy, plant.z + dz) !== 0) continue;
            if (this.world.set(plant.x + dx, crownY + dy, plant.z + dz, B.LEAFBLOOM)) {
              cells.push([plant.x + dx, crownY + dy, plant.z + dz]);
            }
          }
        }
      }
    } else {
      const spots = [
        [0, 0, 0, B.BLOOMSTONE],
        [1, 0, 0, B.GLOWCAP],
        [0, 0, 1, B.BLOOMSTONE],
        [-1, 0, 0, B.BLOOMSTONE],
        [0, 1, 0, B.GLOWCAP],
      ];
      for (const [dx, dy, dz, id] of spots) {
        if (this.world.get(plant.x + dx, plant.y + dy, plant.z + dz) !== 0) continue;
        if (this.world.set(plant.x + dx, plant.y + dy, plant.z + dz, id)) cells.push([plant.x + dx, plant.y + dy, plant.z + dz]);
      }
    }
    this.world.dirty = true;
    this.audio.growth(2);
    this.particles.emit({
      kind: "burst",
      x: plant.x + 0.5,
      y: plant.y + 1.1,
      z: plant.z + 0.5,
      color: plant.kind === "cloud" ? 0xd8c08a : 0xf0b79d,
      count: 22,
      spread: 0.8,
      rise: 2.4,
    });
    this.hooks.onMature?.(plant, cells);
  }

  targetForSeed(target) {
    if (!target) return null;
    return { x: target.x, y: target.y, z: target.z, id: target.id, normal: target.normal };
  }

  // ---------- Heartseed / Heart Tree ----------
  nearHeart(eye, radius = 4.4) {
    const hx = HEARTSTONE.x + 0.5;
    const hz = HEARTSTONE.z + 0.5;
    return Math.hypot(eye.x - hx, eye.z - hz) < radius && Math.abs(eye.y - (this.topY + 1)) < 3.4;
  }

  plantHeart() {
    if (this.heart.planted) return false;
    this.heart.planted = true;
    this.heart.stage = 1;
    const pod = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 8),
      new THREE.MeshLambertMaterial({ color: 0xffe5a8, emissive: 0x8a5a1a, emissiveIntensity: 0.9 }),
    );
    pod.scale.y = 1.5;
    pod.position.set(0.5, this.topY + 1.05, 0.5);
    pod.name = "heartseed-pod";
    this.heart.group.add(pod);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.72, 28),
      new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0.5, this.topY + 1.01, 0.5);
    this.heart.group.add(ring);
    this.audio.plant();
    this.particles.emit({
      kind: "spark",
      x: 0.5,
      y: this.topY + 1.3,
      z: 0.5,
      color: 0xffd98a,
      count: 24,
      spread: 1.0,
      rise: 2.0,
    });
    return true;
  }

  bloomHeart() {
    if (this.heart.bloomed || !this.heart.planted) return false;
    this.heart.bloomed = true;
    this.heart.stage = 2;
    for (const child of [...this.heart.group.children]) this.heart.group.remove(child);

    const baseY = this.topY + 1;
    const trunk = 6;
    for (let i = 0; i < trunk; i += 1) {
      for (let dx = 0; dx <= 1; dx += 1) {
        for (let dz = 0; dz <= 1; dz += 1) this.world.set(dx, baseY + i, dz, B.HEARTWOOD);
      }
      if (i === 0) {
        this.world.set(-1, baseY, 0, B.HEARTWOOD);
        this.world.set(2, baseY, 1, B.HEARTWOOD);
        this.world.set(0, baseY, -1, B.HEARTWOOD);
        this.world.set(1, baseY, 2, B.HEARTWOOD);
      }
    }
    const crown = baseY + trunk;
    for (let dx = -4; dx <= 5; dx += 1) {
      for (let dz = -4; dz <= 5; dz += 1) {
        for (let dy = -1; dy <= 3; dy += 1) {
          const dist = Math.hypot(dx - 0.5, dz - 0.5) + Math.abs(dy) * 1.05;
          if (dist > 4.6) continue;
          if (dy <= 0 && dist < 1.6) continue;
          if (this.world.get(dx, crown + dy, dz) !== 0) continue;
          this.world.set(dx, crown + dy, dz, B.LEAFBLOOM);
        }
      }
    }
    this.world.dirty = true;

    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.78, 1),
      new THREE.MeshBasicMaterial({ color: 0xffe08a }),
    );
    orb.position.set(1, crown + 4.8, 1);
    orb.name = "heart-tree-crown";
    this.heart.group.add(orb);
    this.heart.orb = orb;
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(1.0, 1.5, 32),
      new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.5, side: THREE.DoubleSide }),
    );
    halo.position.set(1, crown + 4.8, 1);
    halo.rotation.x = Math.PI / 2.4;
    this.heart.group.add(halo);
    const glow = new THREE.PointLight(0xffca6a, 5.5, 30, 1.5);
    glow.position.set(1, crown + 4.4, 1);
    this.heart.group.add(glow);
    this.heart.light = glow;

    this.audio.win();
    this.particles.emit({
      kind: "burst",
      x: 0.5,
      y: crown + 1,
      z: 0.5,
      color: 0xffd98a,
      count: 70,
      spread: 3.2,
      rise: 3.4,
    });
    this.particles.emit({
      kind: "spark",
      x: 0.5,
      y: crown + 1.4,
      z: 0.5,
      color: 0xa8f0a0,
      count: 40,
      spread: 4.0,
      rise: 2.2,
    });
    return true;
  }

  heartPrompt(eye) {
    if (!this.nearHeart(eye)) return null;
    if (!this.heart.planted) return "E  plant the Heartseed on the heartstone";
    if (!this.heart.bloomed) return `E  feed the Heartseed  ${SPORES_TO_FEED} sunspores`;
    return "The Heart Tree is in bloom";
  }

  reset() {
    for (const plant of this.plants) this.group.remove(plant.group);
    this.plants = [];
    this.nextId = 1;
    for (const child of [...this.heart.group.children]) {
      this.heart.group.remove(child);
      if (child.isLight) child.dispose?.();
    }
    this.heart.planted = false;
    this.heart.bloomed = false;
    this.heart.stage = 0;
    this.heart.orb = null;
    this.heart.light = null;
    this.heart.pulse = 0;
  }

  demoHeart(bloomed) {
    this.heart.planted = true;
    if (bloomed) this.bloomHeart();
    else this.plantHeart();
  }
}
