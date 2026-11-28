// Sky, sun, dusk light and the clouds drifting far below the islands.
import * as THREE from "three";
import { SKY } from "./config.js";
import { mulberry32 } from "./random.js";

const SKY_VERT = `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const SKY_FRAG = `
uniform vec3 topColor;
uniform vec3 horizonColor;
uniform vec3 sunColor;
uniform vec3 sunDir;
varying vec3 vWorld;
void main() {
  vec3 dir = normalize(vWorld - cameraPosition);
  float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
  float band = smoothstep(0.34, 0.62, h);
  vec3 col = mix(horizonColor, topColor, band);
  float sun = max(dot(dir, normalize(sunDir)), 0.0);
  col += sunColor * pow(sun, 220.0) * 1.5;
  col += sunColor * pow(sun, 8.0) * 0.22;
  float haze = pow(1.0 - abs(dir.y), 5.0);
  col += horizonColor * haze * 0.22;
  gl_FragColor = vec4(col, 1.0);
}`;

export class Sky {
  constructor(scene, seed) {
    this.scene = scene;
    this.seed = seed;
    this.dayRatio = 1;
    this.sunDir = new THREE.Vector3(0.45, 0.72, 0.35).normalize();

    this.uniforms = {
      topColor: { value: new THREE.Color(SKY.dayTop) },
      horizonColor: { value: new THREE.Color(SKY.dayHorizon) },
      sunColor: { value: new THREE.Color(0xfff0c4) },
      sunDir: { value: this.sunDir.clone() },
    };
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(420, 24, 14),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    dome.name = "sky-dome";
    scene.add(dome);
    this.dome = dome;

    scene.fog = new THREE.Fog(0xbfd9cf, 50, 145);

    this.hemi = new THREE.HemisphereLight(0xd7f0e2, 0x33443a, 1.35);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xffe9bd, 1.85);
    this.sun.position.set(38, 62, 24);
    scene.add(this.sun);

    this.fill = new THREE.DirectionalLight(0x9fd7d0, 0.45);
    this.fill.position.set(-40, 22, -46);
    scene.add(this.fill);

    this.stars = this.makeStars();
    scene.add(this.stars);

    this.clouds = this.makeClouds();
    scene.add(this.clouds);
  }

  makeStars() {
    const count = 420;
    const rng = mulberry32(this.seed ^ 0x57a2);
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const theta = rng() * Math.PI * 2;
      const phi = 0.06 + rng() * 1.15;
      const r = 300 + rng() * 60;
      positions[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
      positions[i * 3 + 1] = Math.sin(phi) * r;
      positions[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfff6da,
      size: 2.1,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    const stars = new THREE.Points(geo, mat);
    stars.name = "dusk-stars";
    this.starMaterial = mat;
    return stars;
  }

  makeClouds() {
    const rng = mulberry32(this.seed ^ 0x2c19);
    const count = 64;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshLambertMaterial({
      color: 0xf4f3e4,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      fog: true,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.name = "cloud-floor";
    mesh.frustumCulled = false;
    const dummy = new THREE.Object3D();
    this.cloudSeeds = [];
    for (let i = 0; i < count; i += 1) {
      const x = -70 + rng() * 175;
      const z = -70 + rng() * 180;
      const y = -34 + rng() * 14;
      const sx = 5 + rng() * 13;
      const sy = 0.8 + rng() * 1.3;
      const sz = 4 + rng() * 9;
      dummy.position.set(x, y, z);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      this.cloudSeeds.push({ x, y, z, sx, sy, sz, speed: 0.35 + rng() * 0.7 });
    }
    mesh.instanceMatrix.needsUpdate = true;
    this.cloudDummy = dummy;
    return mesh;
  }

  update(dayRatio, dt) {
    this.dayRatio = dayRatio;
    const t = THREE.MathUtils.clamp(dayRatio, 0, 1);
    const toDay = THREE.MathUtils.smoothstep(t, 0.32, 0.92);
    const toDusk = THREE.MathUtils.smoothstep(t, 0, 0.55);

    const night = {
      top: new THREE.Color(SKY.nightTop),
      horizon: new THREE.Color(SKY.nightHorizon),
    };
    const dusk = {
      top: new THREE.Color(SKY.duskTop),
      horizon: new THREE.Color(SKY.duskHorizon),
    };
    const day = {
      top: new THREE.Color(SKY.dayTop),
      horizon: new THREE.Color(SKY.dayHorizon),
    };
    this.uniforms.topColor.value.copy(night.top).lerp(dusk.top, toDusk).lerp(day.top, toDay);
    this.uniforms.horizonColor.value.copy(night.horizon).lerp(dusk.horizon, toDusk).lerp(day.horizon, toDay);
    this.uniforms.sunColor.value.setHex(0xfff0c4).lerp(new THREE.Color(0xff9a5f), 1 - toDay);

    const angle = Math.PI * (0.14 + 0.62 * t);
    this.sunDir.set(Math.cos(angle) * 0.9, Math.sin(angle) * 0.85 + 0.08, 0.34).normalize();
    this.uniforms.sunDir.value.copy(this.sunDir);

    this.sun.position.copy(this.sunDir).multiplyScalar(78);
    this.sun.intensity = 0.18 + 1.8 * THREE.MathUtils.smoothstep(t, 0.1, 0.78);
    this.sun.color.setHex(0xffe9bd).lerp(new THREE.Color(0xff9668), 1 - toDay);
    this.hemi.intensity = 0.34 + 1.05 * THREE.MathUtils.smoothstep(t, 0.08, 0.72);
    this.fill.intensity = 0.12 + 0.4 * toDay;

    const fogColor = this.uniforms.horizonColor.value.clone().lerp(this.uniforms.topColor.value, 0.45);
    this.scene.fog.color.copy(fogColor);
    if (this.starMaterial) this.starMaterial.opacity = Math.max(0, 1 - toDusk * 1.6);

    const dummy = this.cloudDummy;
    for (let i = 0; i < this.cloudSeeds.length; i += 1) {
      const c = this.cloudSeeds[i];
      c.x += c.speed * dt;
      if (c.x > 105) c.x = -72;
      dummy.position.set(c.x, c.y, c.z);
      dummy.scale.set(c.sx, c.sy, c.sz);
      dummy.rotation.y = 0;
      dummy.updateMatrix();
      this.clouds.setMatrixAt(i, dummy.matrix);
    }
    this.clouds.instanceMatrix.needsUpdate = true;
    if (this.clouds.material) this.clouds.material.opacity = 0.2 + toDay * 0.26;
  }
}
