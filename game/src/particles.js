// One pooled particle cloud for break debris, growth shimmer and sunspore sparkles.

import * as THREE from 'three';

const MAX = 700;

export class Particles {
  constructor(scene) {
    this.positions = new Float32Array(MAX * 3);
    this.colors = new Float32Array(MAX * 3);
    this.baseColors = new Float32Array(MAX * 3);
    this.velocities = new Float32Array(MAX * 3);
    this.life = new Float32Array(MAX);
    this.maxLife = new Float32Array(MAX);
    this.cursor = 0;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    geo.setDrawRange(0, MAX);
    this.geometry = geo;

    const mat = new THREE.PointsMaterial({
      size: 0.16,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.name = 'particles';
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    scene.add(this.points);

    // park every particle far below the world until it is used
    for (let i = 0; i < MAX; i += 1) this.positions[i * 3 + 1] = -999;
  }

  spawn(x, y, z, color, { count = 10, speed = 2.4, up = 1.6, life = 0.8, spread = 0.35 } = {}) {
    const col = new THREE.Color(color);
    for (let n = 0; n < count; n += 1) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % MAX;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const mag = speed * (0.35 + Math.random() * 0.8);
      this.positions[i * 3] = x + (Math.random() - 0.5) * spread;
      this.positions[i * 3 + 1] = y + (Math.random() - 0.5) * spread;
      this.positions[i * 3 + 2] = z + (Math.random() - 0.5) * spread;
      this.velocities[i * 3] = Math.cos(theta) * Math.sin(phi) * mag;
      this.velocities[i * 3 + 1] = Math.abs(Math.cos(phi)) * mag * 0.6 + up * (0.4 + Math.random());
      this.velocities[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * mag;
      const shade = 0.8 + Math.random() * 0.4;
      this.baseColors[i * 3] = col.r * shade;
      this.baseColors[i * 3 + 1] = col.g * shade;
      this.baseColors[i * 3 + 2] = col.b * shade;
      this.colors[i * 3] = this.baseColors[i * 3];
      this.colors[i * 3 + 1] = this.baseColors[i * 3 + 1];
      this.colors[i * 3 + 2] = this.baseColors[i * 3 + 2];
      this.life[i] = life * (0.7 + Math.random() * 0.6);
      this.maxLife[i] = this.life[i];
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }

  burstBlock(x, y, z, color) {
    this.spawn(x + 0.5, y + 0.5, z + 0.5, color, {
      count: 16, speed: 3.2, up: 1.2, life: 0.7, spread: 0.8,
    });
  }

  sparkle(x, y, z, color = 0x9bffcf, count = 12) {
    this.spawn(x, y + 0.4, z, color, {
      count, speed: 0.9, up: 1.9, life: 1.1, spread: 0.7,
    });
  }

  update(dt) {
    let changed = false;
    for (let i = 0; i < MAX; i += 1) {
      if (this.life[i] <= 0) continue;
      changed = true;
      this.life[i] -= dt;
      const idx = i * 3;
      if (this.life[i] <= 0) {
        this.positions[idx + 1] = -999;
        continue;
      }
      this.velocities[idx + 1] -= 9.5 * dt;
      this.velocities[idx] *= 0.985;
      this.velocities[idx + 2] *= 0.985;
      this.positions[idx] += this.velocities[idx] * dt;
      this.positions[idx + 1] += this.velocities[idx + 1] * dt;
      this.positions[idx + 2] += this.velocities[idx + 2] * dt;
      const fade = Math.max(0, this.life[i] / this.maxLife[i]);
      this.colors[idx] = this.baseColors[idx] * fade;
      this.colors[idx + 1] = this.baseColors[idx + 1] * fade;
      this.colors[idx + 2] = this.baseColors[idx + 2] * fade;
    }
    if (changed) {
      this.geometry.attributes.position.needsUpdate = true;
      this.geometry.attributes.color.needsUpdate = true;
    }
  }

  clear() {
    for (let i = 0; i < MAX; i += 1) {
      this.life[i] = 0;
      this.positions[i * 3 + 1] = -999;
      this.colors[i * 3] = 0;
      this.colors[i * 3 + 1] = 0;
      this.colors[i * 3 + 2] = 0;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }

  dispose() {
    this.points.removeFromParent();
    this.geometry.dispose();
    this.points.material.dispose();
  }
}
