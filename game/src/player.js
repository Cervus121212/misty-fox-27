// First-person player: mouse-look, block-collision movement, jumping and the
// respawn point at camp. Feet position is `position`; the camera sits at eye height.

import * as THREE from 'three';
import { CONFIG } from './config.js';

const EPS = 0.001;
const forwardVec = new THREE.Vector3();
const rightVec = new THREE.Vector3();
const wish = new THREE.Vector3();
const lookDir = new THREE.Vector3();

export class Player {
  constructor(camera, world) {
    this.camera = camera;
    this.world = world;
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.invulnerable = 0;
    this.bob = 0;
    this.reset(world.spawn);
  }

  reset(spawn) {
    this.position.set(spawn.x, spawn.y, spawn.z);
    this.velocity.set(0, 0, 0);
    this.yaw = Math.PI * 0.15;
    this.pitch = -0.06;
    this.onGround = false;
    this.invulnerable = 0;
    this.syncCamera(0);
  }

  respawn(spawn) {
    this.reset(spawn);
    this.invulnerable = 1.2;
  }

  look(dx, dy) {
    this.yaw -= dx * 0.0022;
    this.pitch -= dy * 0.0022;
    const limit = Math.PI / 2 - 0.02;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
  }

  direction() {
    const cp = Math.cos(this.pitch);
    lookDir.set(
      -Math.sin(this.yaw) * cp,
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * cp,
    );
    return lookDir;
  }

  eyePosition(target = new THREE.Vector3()) {
    return target.set(
      this.position.x,
      this.position.y + CONFIG.eyeHeight,
      this.position.z,
    );
  }

  collides(x, y, z) {
    const r = CONFIG.playerRadius;
    const h = CONFIG.playerHeight;
    const minX = Math.floor(x - r + EPS);
    const maxX = Math.floor(x + r - EPS);
    const minY = Math.floor(y + EPS);
    const maxY = Math.floor(y + h - EPS);
    const minZ = Math.floor(z - r + EPS);
    const maxZ = Math.floor(z + r - EPS);
    for (let bx = minX; bx <= maxX; bx += 1) {
      for (let by = minY; by <= maxY; by += 1) {
        for (let bz = minZ; bz <= maxZ; bz += 1) {
          if (this.world.solid(bx, by, bz)) return true;
        }
      }
    }
    return false;
  }

  update(dt, input) {
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    forwardVec.set(-sin, 0, -cos);
    rightVec.set(cos, 0, -sin);

    wish.set(0, 0, 0);
    if (input.forward) wish.add(forwardVec);
    if (input.back) wish.sub(forwardVec);
    if (input.right) wish.add(rightVec);
    if (input.left) wish.sub(rightVec);
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(CONFIG.walkSpeed);

    this.velocity.x = wish.x;
    this.velocity.z = wish.z;

    if (input.jump && this.onGround) {
      this.velocity.y = CONFIG.jumpSpeed;
      this.onGround = false;
    }
    this.velocity.y -= CONFIG.gravity * dt;
    if (this.velocity.y < -40) this.velocity.y = -40;

    // Axis-separated movement so a wall stops one direction and lets the other slide.
    const nx = this.position.x + this.velocity.x * dt;
    if (!this.collides(nx, this.position.y, this.position.z)) {
      this.position.x = nx;
    } else {
      this.velocity.x = 0;
    }

    const nz = this.position.z + this.velocity.z * dt;
    if (!this.collides(this.position.x, this.position.y, nz)) {
      this.position.z = nz;
    } else {
      this.velocity.z = 0;
    }

    const ny = this.position.y + this.velocity.y * dt;
    if (!this.collides(this.position.x, ny, this.position.z)) {
      this.position.y = ny;
      this.onGround = false;
    } else if (this.velocity.y <= 0) {
      this.onGround = true;
      this.velocity.y = 0;
    } else {
      this.velocity.y = 0;
    }

    if (this.invulnerable > 0) this.invulnerable = Math.max(0, this.invulnerable - dt);

    // gentle head bob for walking feel
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    this.bob += dt * speed * 1.9;
    this.syncCamera(speed);
  }

  syncCamera(speed) {
    const bobY = this.onGround ? Math.sin(this.bob) * 0.035 * Math.min(1, speed / 4) : 0;
    const bobX = this.onGround ? Math.cos(this.bob * 0.5) * 0.02 * Math.min(1, speed / 4) : 0;
    this.camera.position.set(
      this.position.x + bobX,
      this.position.y + CONFIG.eyeHeight + bobY,
      this.position.z,
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }

  // Is a placed block going to trap the player?
  wouldTrap(x, y, z) {
    const r = CONFIG.playerRadius + 0.08;
    const h = CONFIG.playerHeight - 0.08;
    const p = this.position;
    return (
      p.x + r > x && p.x - r < x + 1
      && p.y + h > y && p.y + 0.02 < y + 1
      && p.z + r > z && p.z - r < z + 1
    );
  }
}
