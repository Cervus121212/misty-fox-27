import * as THREE from '../vendor/three.min.js';

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.time = 0; // seconds
    this.dayLength = 420;
    this.hemi = new THREE.HemisphereLight(0x9ecfff, 0x3a5a3a, 0.9);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0d0, 1.0);
    this.sun.position.set(40, 60, 20);
    scene.add(this.sun);
    this.ambient = new THREE.AmbientLight(0x6688aa, 0.3);
    scene.add(this.ambient);
    // sky background
    this.scene.background = new THREE.Color(0x87ceeb);
    this.scene.fog = new THREE.Fog(0x87ceeb, 60, 140);
    this.clouds = [];
    this._buildClouds();
    this.apply();
  }

  _buildClouds() {
    const geo = new THREE.BoxGeometry(6, 1, 4);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 });
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set((Math.random()-0.5)*120, -8 - Math.random()*6, (Math.random()-0.5)*120);
      this.scene.add(m);
      this.clouds.push(m);
    }
  }

  apply() {
    const r = Math.min(1, this.time / this.dayLength);
    // darken
    const skyColor = new THREE.Color().lerpColors(new THREE.Color(0x87ceeb), new THREE.Color(0x2a1a3a), r);
    this.scene.background = skyColor;
    this.scene.fog.color.copy(skyColor);
    this.hemi.intensity = 0.9 - r*0.6;
    this.sun.intensity = 1.0 - r*0.7;
    this.ambient.intensity = 0.3 - r*0.2;
  }

  update(dt) {
    this.time += dt;
    if (this.time > this.dayLength) this.time = this.dayLength;
    // drift clouds
    for (const c of this.clouds) c.position.x += dt*2;
    this.apply();
  }

  setTime(t) { this.time = t; this.apply(); }
}
