// The sky over Verdant Drift: a gradient dome, a low sun, clouds drifting through
// the void below the islands and stars that fade in as dusk takes the light.

import * as THREE from 'three';
import { mulberry32 } from './random.js';

const DAY = {
  top: new THREE.Color('#8fd0f2'),
  bottom: new THREE.Color('#dff3ea'),
  fog: new THREE.Color('#cfe9e4'),
  sun: new THREE.Color('#fff4d2'),
  hemisphere: new THREE.Color('#cfe9ff'),
};

const DUSK = {
  top: new THREE.Color('#3d3566'),
  bottom: new THREE.Color('#c9744f'),
  fog: new THREE.Color('#a4766a'),
  sun: new THREE.Color('#ff9a63'),
  hemisphere: new THREE.Color('#8d6b8f'),
};

export class Sky {
  constructor(scene, seed) {
    this.scene = scene;
    this.seed = seed >>> 0;
    this.dusk = 0;
    this.time = 0;
    this.uniforms = {
      topColor: { value: DAY.top.clone() },
      bottomColor: { value: DAY.bottom.clone() },
      offset: { value: 18 },
      exponent: { value: 0.85 },
    };

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(420, 24, 16),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: `
          varying vec3 vWorld;
          void main() {
            vWorld = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 topColor;
          uniform vec3 bottomColor;
          uniform float offset;
          uniform float exponent;
          varying vec3 vWorld;
          void main() {
            float h = normalize(vWorld + vec3(0.0, offset, 0.0)).y;
            float f = pow(max(h, 0.0), exponent);
            gl_FragColor = vec4(mix(bottomColor, topColor, f), 1.0);
          }
        `,
      }),
    );
    dome.frustumCulled = false;
    this.dome = dome;
    scene.add(dome);

    // Sun: a glowing disc that sinks toward the horizon as dusk comes.
    this.sun = new THREE.Mesh(
      new THREE.SphereGeometry(16, 16, 12),
      new THREE.MeshBasicMaterial({ color: DAY.sun.clone(), fog: false }),
    );
    this.sun.position.set(-150, 120, -210);
    scene.add(this.sun);

    this.light = new THREE.DirectionalLight(0xfff2d6, 2.0);
    this.light.position.set(-60, 90, -40);
    scene.add(this.light);
    this.hemisphere = new THREE.HemisphereLight(DAY.hemisphere, 0x3d4a34, 1.15);
    scene.add(this.hemisphere);
    scene.fog = new THREE.Fog(DAY.fog.clone(), 70, 330);

    this.buildClouds();
    this.buildStars();
  }

  buildClouds() {
    const rng = mulberry32(this.seed ^ 0x5f3759df);
    this.clouds = new THREE.Group();
    this.clouds.name = 'void-clouds';
    const material = new THREE.MeshLambertMaterial({ color: '#f4fbff', flatShading: true });
    for (let i = 0; i < 26; i += 1) {
      const cloud = new THREE.Group();
      const puffs = 3 + Math.floor(rng() * 4);
      for (let p = 0; p < puffs; p += 1) {
        const w = 8 + rng() * 22;
        const h = 2 + rng() * 3;
        const d = 6 + rng() * 16;
        const puff = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
        puff.position.set((rng() - 0.5) * 22, (rng() - 0.5) * 3, (rng() - 0.5) * 18);
        cloud.add(puff);
      }
      const angle = rng() * Math.PI * 2;
      const radius = 30 + rng() * 190;
      cloud.position.set(Math.cos(angle) * radius, -16 - rng() * 26, Math.sin(angle) * radius);
      cloud.userData.speed = 0.6 + rng() * 1.2;
      this.clouds.add(cloud);
    }
    this.scene.add(this.clouds);
  }

  buildStars() {
    const rng = mulberry32(this.seed ^ 0x1234567);
    const positions = [];
    for (let i = 0; i < 340; i += 1) {
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(0.05 + rng() * 0.95);
      const r = 380;
      positions.push(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    this.starMaterial = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 2.6,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.stars = new THREE.Points(geometry, this.starMaterial);
    this.stars.frustumCulled = false;
    this.scene.add(this.stars);
  }

  /** dusk: 0 at noon, 1 when the wither arrives. */
  update(dt, dusk) {
    this.time += dt;
    this.dusk = Math.max(0, Math.min(1, dusk));
    const t = this.dusk;
    this.uniforms.topColor.value.copy(DAY.top).lerp(DUSK.top, t);
    this.uniforms.bottomColor.value.copy(DAY.bottom).lerp(DUSK.bottom, t);
    this.scene.fog.color.copy(DAY.fog).lerp(DUSK.fog, t);

    this.sun.material.color.copy(DAY.sun).lerp(DUSK.sun, t);
    this.sun.position.set(-150 + t * 40, 120 - t * 92, -210 + t * 60);

    this.light.color.copy(DAY.sun).lerp(DUSK.sun, t);
    this.light.intensity = 2.0 - t * 1.2;
    this.light.position.set(-60 + t * 70, 90 - t * 70, -40 + t * 40);
    this.hemisphere.color.copy(DAY.hemisphere).lerp(DUSK.hemisphere, t);
    this.hemisphere.intensity = 1.15 - t * 0.45;

    this.starMaterial.opacity = Math.max(0, (t - 0.45) / 0.55) * 0.95;

    for (const cloud of this.clouds.children) {
      cloud.position.x += cloud.userData.speed * dt;
      if (cloud.position.x > 230) cloud.position.x = -230;
    }
    this.dome.position.set(0, 40, 0);
    this.stars.position.set(0, 40, 0);
  }

  /** Colour the HUD clock bar uses for the dusk gradient. */
  static duskTint(t) {
    return `linear-gradient(90deg, #f6d78a 0%, #f0a35f ${Math.round((1 - t) * 60 + 20)}%, #c96a5a 100%)`;
  }
}
