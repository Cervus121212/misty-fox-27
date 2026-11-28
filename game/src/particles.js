// One instanced cube pool handles every burst: mining chips, growth sparkles,
// dew droplets and the Heart Tree bloom.

import * as THREE from 'three';

const MAX = 320;

export class Particles {
  constructor(scene) {
    const geometry = new THREE.BoxGeometry(0.2, 0.2, 0.2);
    const material = new THREE.MeshLambertMaterial({ vertexColors: false });
    this.mesh = new THREE.InstancedMesh(geometry, material, MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = MAX;
    const white = new THREE.Color('#ffffff');
    for (let i = 0; i < MAX; i += 1) this.mesh.setColorAt(i, white);
    scene.add(this.mesh);

    this.items = [];
    for (let i = 0; i < MAX; i += 1) {
      this.items.push({ life: 0, max: 1, pos: new THREE.Vector3(), vel: new THREE.Vector3(), spin: 0, size: 1, gravity: 18 });
    }
    this.cursor = 0;
    this.matrix = new THREE.Matrix4();
    this.quat = new THREE.Quaternion();
    this.scale = new THREE.Vector3();
    this.hidden = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX; i += 1) this.mesh.setMatrixAt(i, this.hidden);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.dirtyColor = false;
  }

  spawn(x, y, z, color, options = {}) {
    const item = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % MAX;
    item.max = options.life ?? 0.7;
    item.life = item.max;
    item.pos.set(x, y, z);
    item.vel.set(
      (Math.random() - 0.5) * (options.spread ?? 3.4),
      (options.up ?? 2.4) + Math.random() * 2,
      (Math.random() - 0.5) * (options.spread ?? 3.4),
    );
    item.gravity = options.gravity ?? 18;
    item.size = options.size ?? 0.8;
    item.spin = Math.random() * 6;
    const index = this.items.indexOf(item);
    this.mesh.setColorAt(index, color);
    this.dirtyColor = true;
    return item;
  }

  burst(x, y, z, color, count = 10, options = {}) {
    for (let i = 0; i < count; i += 1) {
      this.spawn(
        x + (Math.random() - 0.5) * 0.7,
        y + (Math.random() - 0.5) * 0.7,
        z + (Math.random() - 0.5) * 0.7,
        color,
        options,
      );
    }
  }

  /** A gentle upward shimmer, used for growth stages and the Heart Tree. */
  sparkle(x, y, z, color, count = 6) {
    for (let i = 0; i < count; i += 1) {
      this.spawn(x + (Math.random() - 0.5) * 0.9, y + Math.random() * 0.9, z + (Math.random() - 0.5) * 0.9, color, {
        life: 1.4,
        up: 0.7,
        spread: 0.5,
        gravity: -1.4,
        size: 0.5,
      });
    }
  }

  update(dt) {
    let colorsChanged = false;
    for (let i = 0; i < MAX; i += 1) {
      const item = this.items[i];
      if (item.life <= 0) continue;
      item.life -= dt;
      if (item.life <= 0) {
        this.mesh.setMatrixAt(i, this.hidden);
        colorsChanged = true;
        continue;
      }
      item.vel.y -= item.gravity * dt;
      item.pos.addScaledVector(item.vel, dt);
      item.spin += dt * 6;
      const fade = Math.max(0.05, item.life / item.max);
      this.quat.setFromEuler(new THREE.Euler(item.spin, item.spin * 0.7, 0));
      this.scale.setScalar(fade * item.size);
      this.matrix.compose(item.pos, this.quat, this.scale);
      this.mesh.setMatrixAt(i, this.matrix);
      colorsChanged = true;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (colorsChanged || this.dirtyColor) {
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
      this.dirtyColor = false;
    }
  }

  clear() {
    for (let i = 0; i < MAX; i += 1) {
      this.items[i].life = 0;
      this.mesh.setMatrixAt(i, this.hidden);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
