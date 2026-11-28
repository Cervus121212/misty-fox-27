// First-person player: voxel collision, jumping, mining and placing, lives and the
// respawn at camp. The camera lives here so look and movement stay in one place.

import * as THREE from 'three';
import { B, LIVES, PLAYER, START_KIT, WORLD_FLOOR } from './config.js';

const HALF = PLAYER.width / 2;
const EPS = 1e-4;

export class Player {
  constructor(camera, world) {
    this.camera = camera;
    this.world = world;
    this.position = new THREE.Vector3(PLAYER.spawn.x, PLAYER.spawn.y, PLAYER.spawn.z);
    this.velocity = new THREE.Vector3();
    this.yaw = PLAYER.spawn.yaw;
    this.pitch = -0.08;
    this.onGround = false;
    this.lives = LIVES;
    this.inventory = { ...START_KIT.blocks };
    this.seeds = START_KIT.seeds;
    this.dew = START_KIT.dew;
    this.sunspores = START_KIT.sunspores;
    this.heartseed = START_KIT.heartseed;
    this.selected = 0;
    this.mined = 0;
    this.placed = 0;
    this.planted = 0;
    this.watered = 0;
    this.walkPhase = 0;
    this.shake = 0;
    this.locked = true;
    this.spawnPoint = { ...PLAYER.spawn };
    this.placeAtSpawnPoint();
  }

  /** Drop the player onto the highest block near the camp spawn. */
  placeAtSpawnPoint() {
    const sx = Math.round(PLAYER.spawn.x);
    const sz = Math.round(PLAYER.spawn.z);
    let y = this.world.surfaceY(sx, sz);
    if (y < 0) y = PLAYER.spawn.y;
    this.position.set(sx + 0.5, y + 1.05, sz + 0.5);
    this.spawnPoint = { x: this.position.x, y: this.position.y, z: this.position.z, yaw: PLAYER.spawn.yaw };
    this.velocity.set(0, 0, 0);
  }

  eyePosition() {
    return new THREE.Vector3(this.position.x, this.position.y + PLAYER.eye, this.position.z);
  }

  lookDirection() {
    const cp = Math.cos(this.pitch);
    return new THREE.Vector3(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
  }

  applyLook(dx, dy) {
    const sensitivity = 0.0022;
    this.yaw -= dx * sensitivity;
    this.pitch -= dy * sensitivity;
    const limit = Math.PI / 2 - 0.02;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
    if (this.yaw > Math.PI) this.yaw -= Math.PI * 2;
    if (this.yaw < -Math.PI) this.yaw += Math.PI * 2;
  }

  collides(x, y, z) {
    const minX = Math.floor(x - HALF + EPS);
    const maxX = Math.floor(x + HALF - EPS);
    const minY = Math.floor(y + EPS);
    const maxY = Math.floor(y + PLAYER.height - EPS);
    const minZ = Math.floor(z - HALF + EPS);
    const maxZ = Math.floor(z + HALF - EPS);
    for (let bx = minX; bx <= maxX; bx += 1) {
      for (let by = minY; by <= maxY; by += 1) {
        for (let bz = minZ; bz <= maxZ; bz += 1) {
          if (this.world.isSolid(bx, by, bz)) return true;
        }
      }
    }
    return false;
  }

  /** Step the body forward on one axis, refusing a move that would tunnel into blocks. */
  moveAxis(axis, delta) {
    if (delta === 0) return false;
    const steps = Math.max(1, Math.ceil(Math.abs(delta) / 0.2));
    const stepDelta = delta / steps;
    for (let i = 0; i < steps; i += 1) {
      const next = this.position.clone();
      next[axis] += stepDelta;
      if (!this.collides(next.x, next.y, next.z)) {
        this.position.copy(next);
      } else {
        // One-block step assist: walk up ledges without jumping.
        if (axis !== 'y' && this.onGround) {
          const raised = next.clone();
          raised.y += 1.02;
          if (!this.collides(raised.x, raised.y, raised.z)) {
            this.position.copy(raised);
            continue;
          }
        }
        this.velocity[axis] = 0;
        return false;
      }
    }
    return true;
  }

  update(dt, input) {
    const look = input.consumeLook();
    if (look.x || look.y) this.applyLook(look.x, look.y);

    const axis = input.axis();
    const speed = PLAYER.speed;
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    let wishX = 0;
    let wishZ = 0;
    if (axis.forward !== 0) {
      wishX -= sinY * axis.forward;
      wishZ -= cosY * axis.forward;
    }
    if (axis.strafe !== 0) {
      wishX += cosY * axis.strafe;
      wishZ -= sinY * axis.strafe;
    }
    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 0) {
      wishX = (wishX / wishLen) * speed;
      wishZ = (wishZ / wishLen) * speed;
    }
    const accel = this.onGround ? 14 : 6;
    this.velocity.x += (wishX - this.velocity.x) * Math.min(1, accel * dt);
    this.velocity.z += (wishZ - this.velocity.z) * Math.min(1, accel * dt);

    if (axis.jump && this.onGround) {
      this.velocity.y = PLAYER.jump;
      this.onGround = false;
    }
    this.velocity.y -= PLAYER.gravity * dt;
    this.velocity.y = Math.max(this.velocity.y, -32);

    this.moveAxis('x', this.velocity.x * dt);
    this.moveAxis('z', this.velocity.z * dt);
    const beforeY = this.position.y;
    const movedY = this.moveAxis('y', this.velocity.y * dt);
    if (!movedY && this.velocity.y < 0) {
      this.onGround = true;
      this.position.y = Math.round(this.position.y * 100) / 100;
    } else {
      this.onGround = false;
    }
    if (this.onGround && Math.abs(this.position.y - beforeY) < 1e-6 && this.velocity.y <= 0) {
      this.onGround = true;
    }

    const horizontalSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    this.walkPhase += horizontalSpeed * dt * 1.8;
    this.shake = Math.max(0, this.shake - dt * 2.4);

    const bob = this.onGround ? Math.sin(this.walkPhase) * Math.min(0.045, horizontalSpeed * 0.01) : 0;
    this.syncCamera(bob);
  }

  /** Place the camera at the eye, with the current look, without simulating physics. */
  syncCamera(bob = 0) {
    const shakeX = (Math.random() - 0.5) * this.shake * 0.18;
    const shakeY = (Math.random() - 0.5) * this.shake * 0.18;
    this.camera.position.set(
      this.position.x + shakeX,
      this.position.y + PLAYER.eye + bob + shakeY,
      this.position.z,
    );
    this.camera.rotation.set(this.pitch, this.yaw, Math.sin(this.walkPhase * 0.5) * 0.006, 'YXZ');
    this.camera.updateMatrixWorld();
  }

  /** Below the islands, or too far out: one life gone. */
  isFalling() {
    return this.position.y < WORLD_FLOOR;
  }

  fall() {
    this.lives = Math.max(0, this.lives - 1);
    this.shake = 1.4;
    return this.lives;
  }

  respawn() {
    this.position.set(this.spawnPoint.x, this.spawnPoint.y, this.spawnPoint.z);
    this.velocity.set(0, 0, 0);
    this.yaw = this.spawnPoint.yaw;
    this.pitch = -0.08;
  }

  addBlock(kind, amount = 1) {
    this.inventory[kind] = (this.inventory[kind] ?? 0) + amount;
  }

  takeBlock(kind) {
    if ((this.inventory[kind] ?? 0) <= 0) return false;
    this.inventory[kind] -= 1;
    return true;
  }

  /** Mine the block under the crosshair. Returns the block that was removed. */
  mine() {
    const hit = this.world.raycast(this.eyePosition(), this.lookDirection(), PLAYER.reach);
    if (!hit) return null;
    if (hit.kind === B.HEARTWOOD && hit.x === this.world.heart.x && hit.y === this.world.heart.y && hit.z === this.world.heart.z) {
      return { x: hit.x, y: hit.y, z: hit.z, kind: hit.kind, protected: true };
    }
    if (!this.world.set(hit.x, hit.y, hit.z, B.AIR)) return null;
    this.mined += 1;
    return { x: hit.x, y: hit.y, z: hit.z, kind: hit.kind, normal: hit.normal };
  }

  /** Place the selected block against the face under the crosshair. */
  place(kind) {
    if (kind === B.HEARTWOOD && !this.takeBlock(B.HEARTWOOD)) return null;
    const hit = this.world.raycast(this.eyePosition(), this.lookDirection(), PLAYER.reach);
    if (!hit) return null;
    const x = hit.x + hit.normal.x;
    const y = hit.y + hit.normal.y;
    const z = hit.z + hit.normal.z;
    if (this.world.get(x, y, z) !== B.AIR) return null;
    // Never entomb the player in a block they are standing in.
    const px = this.position.x;
    const py = this.position.y;
    const pz = this.position.z;
    const insidePlayer =
      x + 1 > px - HALF && x < px + HALF && z + 1 > pz - HALF && z < pz + HALF && y + 1 > py && y < py + PLAYER.height;
    if (insidePlayer) return null;
    if (kind !== B.HEARTWOOD && !this.takeBlock(kind)) return null;
    if (!this.world.set(x, y, z, kind)) return null;
    this.placed += 1;
    return { x, y, z, kind };
  }
}
