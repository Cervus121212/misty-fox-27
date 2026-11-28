// Break debris, growth sparkles and dew drips: one pooled InstancedMesh of tiny
// cubes, plus a slow cloud of pollen motes that hangs over the islands.
import * as THREE from "three";
import { mulberry32 } from "./random.js";

const MAX = 320;

export class Particles {
  constructor(scene, seed) {
    this.scene = scene;
    this.pool = [];
    const geo = new THREE.BoxGeometry(0.13, 0.13, 0.13);
    const mat = new THREE.MeshBasicMaterial({ toneMapped: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.name = "debris-particles";
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.dummy = new THREE.Object3D();
    this.color = new THREE.Color();

    const rng = mulberry32(seed ^ 0x1f3d);
    const count = 260;
    const positions = new Float32Array(count * 3);
    this.moteSeeds = [];
    for (let i = 0; i < count; i += 1) {
      const x = -30 + rng() * 100;
      const y = -2 + rng() * 20;
      const z = -24 + rng() * 78;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      this.moteSeeds.push({ x, y, z, phase: rng() * Math.PI * 2, speed: 0.16 + rng() * 0.3 });
    }
    const geo2 = new THREE.BufferGeometry();
    geo2.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.moteMat = new THREE.PointsMaterial({
      color: 0xfff3c9,
      size: 0.09,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.motes = new THREE.Points(geo2, this.moteMat);
    this.motes.name = "drift-motes";
    scene.add(this.motes);
    this.moteTime = 0;
  }

  emit({ kind = "burst", x, y, z, color = 0xffffff, count = 14, spread = 0.6, rise = 2 }) {
    for (let i = 0; i < count; i += 1) {
      if (this.pool.length >= MAX) this.pool.shift();
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.random() * spread;
      const speed = kind === "drip" ? 0.4 + Math.random() * 0.9 : kind === "spark" ? 0.3 + Math.random() * 0.6 : 1.2 + Math.random() * 2.4;
      this.pool.push({
        x: x + Math.cos(angle) * radius,
        y: y + (Math.random() - 0.3) * spread * 0.6,
        z: z + Math.sin(angle) * radius,
        vx: Math.cos(angle) * speed * (kind === "burst" ? 1.6 : 0.6),
        vy: kind === "drip" ? -speed * 0.7 : rise * (0.4 + Math.random() * 0.9),
        vz: Math.sin(angle) * speed * (kind === "burst" ? 1.6 : 0.6),
        life: 0,
        maxLife: kind === "spark" ? 0.8 + Math.random() * 0.7 : 0.55 + Math.random() * 0.7,
        gravity: kind === "drip" ? 9 : kind === "spark" ? -0.6 : 15,
        size: 0.5 + Math.random() * 1.2,
        color,
      });
    }
  }

  update(dt) {
    const alive = [];
    for (const p of this.pool) {
      p.life += dt;
      if (p.life >= p.maxLife) continue;
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      alive.push(p);
    }
    this.pool = alive;
    for (let i = 0; i < alive.length; i += 1) {
      const p = alive[i];
      const fade = 1 - p.life / p.maxLife;
      this.dummy.position.set(p.x, p.y, p.z);
      const s = p.size * (0.4 + fade * 0.9);
      this.dummy.scale.setScalar(s);
      this.dummy.rotation.set(p.life * 4, p.life * 6, 0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.color.setHex(p.color);
      this.mesh.setColorAt(i, this.color);
    }
    this.mesh.count = alive.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;

    this.moteTime += dt;
    const arr = this.motes.geometry.attributes.position;
    for (let i = 0; i < this.moteSeeds.length; i += 1) {
      const m = this.moteSeeds[i];
      arr.setX(i, m.x + Math.sin(this.moteTime * m.speed + m.phase) * 1.8);
      arr.setY(i, m.y + Math.sin(this.moteTime * m.speed * 0.7 + m.phase * 1.7) * 1.3);
      arr.setZ(i, m.z + Math.cos(this.moteTime * m.speed * 0.8 + m.phase) * 1.5);
    }
    arr.needsUpdate = true;
  }

  setDusk(ratio) {
    if (this.moteMat) this.moteMat.opacity = 0.24 + ratio * 0.32;
  }
}
