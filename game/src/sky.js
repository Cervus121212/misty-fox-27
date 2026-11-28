// Sky dome, sun, drifting under-clouds and the fade into dusk.
// The day cycle is driven by the dusk progress the game timer reports.

import * as THREE from 'three';
import { PALETTE, DUSK_START } from './config.js';

const vertexShader = `
  varying vec3 vWorld;
  void main() {
    vWorld = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = `
  uniform vec3 topColor;
  uniform vec3 horizonColor;
  uniform vec3 voidColor;
  varying vec3 vWorld;
  void main() {
    vec3 dir = normalize(vWorld);
    float h = dir.y;
    vec3 sky = mix(horizonColor, topColor, smoothstep(-0.02, 0.7, h));
    sky = mix(voidColor, sky, smoothstep(-0.5, -0.04, h));
    gl_FragColor = vec4(sky, 1.0);
  }
`;

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.dusk = 0;
    this.time = 0;

    this.uniforms = {
      topColor: { value: new THREE.Color(PALETTE.day.top) },
      horizonColor: { value: new THREE.Color(PALETTE.day.horizon) },
      voidColor: { value: new THREE.Color(0x1a2330) },
    };

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(420, 24, 16),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader,
        fragmentShader,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    dome.name = 'sky-dome';
    dome.frustumCulled = false;
    this.scene.add(dome);
    this.dome = dome;

    this.scene.fog = new THREE.Fog(PALETTE.day.fog, 55, 210);

    this.hemi = new THREE.HemisphereLight(PALETTE.day.ambient, 0x2b3a33, 0.9);
    this.scene.add(this.hemi);

    this.sunLight = new THREE.DirectionalLight(PALETTE.day.light, 1.35);
    this.sunLight.position.set(40, 70, 20);
    this.scene.add(this.sunLight);

    this.sun = new THREE.Mesh(
      new THREE.SphereGeometry(9, 16, 12),
      new THREE.MeshBasicMaterial({ color: PALETTE.day.sun, fog: false }),
    );
    this.sun.name = 'sun';
    this.scene.add(this.sun);

    this.moon = new THREE.Mesh(
      new THREE.SphereGeometry(5, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xdfe8ff, fog: false, transparent: true, opacity: 0 }),
    );
    this.scene.add(this.moon);

    this.clouds = this.makeClouds();
    this.stars = this.makeStars();
  }

  makeClouds() {
    const rng = (() => {
      let a = 20260101;
      return () => {
        a = (a * 1664525 + 1013904223) >>> 0;
        return a / 4294967296;
      };
    })();
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshLambertMaterial({
      color: PALETTE.day.cloud,
      transparent: true,
      opacity: 0.92,
    });
    const count = 110;
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.name = 'underclouds';
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i += 1) {
      const angle = rng() * Math.PI * 2;
      const radius = 20 + rng() * 150;
      dummy.position.set(
        Math.cos(angle) * radius,
        -14 - rng() * 26,
        Math.sin(angle) * radius,
      );
      dummy.scale.set(6 + rng() * 12, 0.6 + rng() * 1.2, 4 + rng() * 9);
      dummy.rotation.y = rng() * Math.PI;
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    this.cloudMaterial = mat;
    return mesh;
  }

  makeStars() {
    const rng = (() => {
      let a = 77123;
      return () => {
        a = (a * 1103515245 + 12345) >>> 0;
        return a / 4294967296;
      };
    })();
    const count = 320;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const theta = rng() * Math.PI * 2;
      const y = 0.15 + rng() * 0.85;
      const r = Math.sqrt(1 - y * y);
      positions[i * 3] = Math.cos(theta) * r * 360;
      positions[i * 3 + 1] = y * 360;
      positions[i * 3 + 2] = Math.sin(theta) * r * 360;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xf4f7ff,
      size: 1.7,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    points.name = 'stars';
    this.scene.add(points);
    this.starMaterial = mat;
    return points;
  }

  update(progress, time) {
    this.time = time;
    const target = Math.max(0, Math.min(1, (progress - DUSK_START) / (1 - DUSK_START)));
    this.dusk += (target - this.dusk) * Math.min(1, 1.6 * 0.016);
    const d = this.dusk;

    const dayTop = new THREE.Color(PALETTE.day.top);
    const duskTop = new THREE.Color(PALETTE.dusk.top);
    const dayHorizon = new THREE.Color(PALETTE.day.horizon);
    const duskHorizon = new THREE.Color(PALETTE.dusk.horizon);

    this.uniforms.topColor.value.copy(dayTop).lerp(duskTop, d);
    this.uniforms.horizonColor.value.copy(dayHorizon).lerp(duskHorizon, d);
    this.uniforms.voidColor.value.setRGB(0.1, 0.14, 0.19).lerp(new THREE.Color(0x1a1030), d);

    this.scene.fog.color.set(PALETTE.day.fog).lerp(new THREE.Color(PALETTE.dusk.fog), d);
    this.sunLight.color.set(PALETTE.day.light).lerp(new THREE.Color(PALETTE.dusk.light), d);
    this.sunLight.intensity = 1.35 - d * 0.85;
    this.hemi.color.set(PALETTE.day.ambient).lerp(new THREE.Color(PALETTE.dusk.ambient), d);
    this.hemi.intensity = 0.9 - d * 0.4;

    const angle = Math.PI * (0.18 + d * 0.26);
    const distance = 300;
    this.sun.position.set(
      Math.cos(angle) * distance,
      Math.sin(angle) * distance * 0.72,
      -140 + d * 40,
    );
    this.sun.material.color.set(PALETTE.day.sun).lerp(new THREE.Color(PALETTE.dusk.sun), d);
    this.sun.scale.setScalar(1 + d * 0.28);
    this.sunLight.position.copy(this.sun.position).multiplyScalar(0.3);

    this.moon.position.set(-this.sun.position.x, this.sun.position.y * 0.8 + 30, this.sun.position.z);
    this.moon.material.opacity = Math.max(0, d * 1.3 - 0.2);
    this.moon.visible = this.moon.material.opacity > 0.01;

    this.starMaterial.opacity = Math.max(0, d - 0.45) * 0.9;
    this.cloudMaterial.color.set(PALETTE.day.cloud).lerp(new THREE.Color(PALETTE.dusk.cloud), d);
    this.clouds.rotation.y = time * 0.004;
    this.clouds.position.y = Math.sin(time * 0.05) * 1.2;

    this.dome.position.y = 0;
  }
}
