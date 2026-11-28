// The player: a small capsule walking a voxel world. It owns look, gravity,
// block collision (with a one-step ledge assist), the target reticle, and the
// two direct verbs — break the block you see, or place the one in your hand.
import * as THREE from "three";
import { BLOCKS } from "./blocks.js";
import { PLAYER } from "./config.js";
import { moveAxis } from "./input.js";

const EPS = 0.0005;

export class Player {
  constructor(scene, camera, world, spawn) {
    this.scene = scene;
    this.camera = camera;
    this.world = world;
    this.spawn = { ...spawn };
    this.position = new THREE.Vector3(spawn.x, spawn.y, spawn.z);
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.bobPhase = 0;
    this.bob = 0;
    this.target = null;
    this.frozen = false;

    const geo = new THREE.BoxGeometry(1.02, 1.02, 1.02);
    this.highlight = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color: 0xfff2c4, transparent: true, opacity: 0.85, depthTest: true }),
    );
    this.highlight.name = "block-target";
    this.highlight.visible = false;
    scene.add(this.highlight);

    this.ghost = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.0, 1.0, 1.0)),
      new THREE.LineBasicMaterial({ color: 0x8ff2d0, transparent: true, opacity: 0.35 }),
    );
    this.ghost.name = "block-placement-ghost";
    this.ghost.visible = false;
    scene.add(this.ghost);
  }

  setSpawn(x, y, z) {
    this.spawn = { x, y, z };
  }

  reset() {
    this.position.set(this.spawn.x, this.spawn.y, this.spawn.z);
    this.velocity.set(0, 0, 0);
    this.yaw = -0.7;
    this.pitch = -0.16;
    this.onGround = false;
  }

  lookAt(target) {
    const eye = this.eyePosition();
    const dx = target.x - eye.x;
    const dy = target.y - eye.y;
    const dz = target.z - eye.z;
    this.yaw = Math.atan2(-dx, -dz);
    this.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }

  eyePosition(out = new THREE.Vector3()) {
    return out.set(this.position.x, this.position.y + PLAYER.eye, this.position.z);
  }

  aimDirection(out = new THREE.Vector3()) {
    const cp = Math.cos(this.pitch);
    return out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp).normalize();
  }

  collides(px = this.position.x, py = this.position.y, pz = this.position.z) {
    const hw = PLAYER.halfWidth;
    const h = PLAYER.height;
    let hit = false;
    this.world.boxesOverlapping(px - hw + EPS, py + EPS, pz - hw + EPS, px + hw - EPS, py + h - EPS, pz + hw - EPS, () => {
      hit = true;
      return true;
    });
    return hit;
  }

  addLook(dx, dy) {
    const sensitivity = 0.0024;
    this.yaw -= dx * sensitivity;
    this.pitch -= dy * sensitivity;
    this.pitch = Math.max(-Math.PI / 2 + 0.08, Math.min(Math.PI / 2 - 0.08, this.pitch));
  }

  update(dt, input, active = true) {
    if (this.frozen) {
      this.camera.position.copy(this.eyePosition());
      this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
      return;
    }
    const speed = PLAYER.walkSpeed;
    let wishX = 0;
    let wishZ = 0;
    if (active) {
      const { forward, strafe } = moveAxis(input);
      if (forward !== 0 || strafe !== 0) {
        const sin = Math.sin(this.yaw);
        const cos = Math.cos(this.yaw);
        wishX = -sin * forward + cos * strafe;
        wishZ = -cos * forward - sin * strafe;
        const len = Math.hypot(wishX, wishZ) || 1;
        wishX = (wishX / len) * speed;
        wishZ = (wishZ / len) * speed;
      }
    }

    const accel = this.onGround ? 16 : 5.5;
    this.velocity.x += (wishX - this.velocity.x) * Math.min(1, accel * dt);
    this.velocity.z += (wishZ - this.velocity.z) * Math.min(1, accel * dt);

    const jumping = active && input.down("Space");
    if (jumping && this.onGround) {
      this.velocity.y = PLAYER.jumpSpeed;
      this.onGround = false;
    }
    this.velocity.y -= PLAYER.gravity * dt;
    if (this.velocity.y < -34) this.velocity.y = -34;

    this.moveHorizontal(this.velocity.x * dt, this.velocity.z * dt);
    this.moveVertical(this.velocity.y * dt);

    const moving = Math.hypot(this.velocity.x, this.velocity.z) > 0.7 && this.onGround;
    if (moving) {
      this.bobPhase += dt * (7 + Math.hypot(this.velocity.x, this.velocity.z) * 0.6);
      this.bob += (Math.sin(this.bobPhase) * 0.038 - this.bob) * Math.min(1, dt * 14);
    } else {
      this.bob += (0 - this.bob) * Math.min(1, dt * 8);
    }

    const eye = this.eyePosition();
    this.camera.position.set(eye.x, eye.y + this.bob, eye.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");

    if (active) this.updateTarget();
    else this.clearTarget();
  }

  moveHorizontal(dx, dz) {
    if (dx !== 0) {
      const before = this.position.x;
      this.position.x += dx;
      if (this.collides()) {
        if (this.onGround && !this.collides(this.position.x, this.position.y + 1.04, this.position.z)) {
          this.position.y += 1.02;
          if (this.collides()) {
            this.position.y -= 1.02;
            this.position.x = before;
          }
        } else {
          this.position.x = before;
        }
        this.velocity.x = 0;
      }
    }
    if (dz !== 0) {
      const before = this.position.z;
      this.position.z += dz;
      if (this.collides()) {
        if (this.onGround && !this.collides(this.position.x, this.position.y + 1.04, this.position.z)) {
          this.position.y += 1.02;
          if (this.collides()) {
            this.position.y -= 1.02;
            this.position.z = before;
          }
        } else {
          this.position.z = before;
        }
        this.velocity.z = 0;
      }
    }
  }

  moveVertical(dy) {
    const hw = PLAYER.halfWidth;
    const h = PLAYER.height;
    this.position.y += dy;
    let highest = -Infinity;
    let lowest = Infinity;
    let touched = false;
    this.world.boxesOverlapping(
      this.position.x - hw + EPS,
      this.position.y + EPS,
      this.position.z - hw + EPS,
      this.position.x + hw - EPS,
      this.position.y + h - EPS,
      this.position.z + hw - EPS,
      (x, y, z) => {
        touched = true;
        highest = Math.max(highest, y + 1);
        lowest = Math.min(lowest, y);
        return false;
      },
    );
    if (!touched) {
      this.onGround = false;
      return;
    }
    if (dy <= 0) {
      this.position.y = highest;
      this.velocity.y = 0;
      this.onGround = true;
    } else {
      this.position.y = lowest - h - 0.002;
      this.velocity.y = 0;
    }
  }

  updateTarget() {
    const eye = this.eyePosition();
    const dir = this.aimDirection();
    const hit = this.world.raycast(eye, dir, PLAYER.reach);
    this.target = hit;
    if (!hit) {
      this.highlight.visible = false;
      this.ghost.visible = false;
      return;
    }
    this.highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    this.highlight.visible = true;
    const gx = hit.x + hit.normal[0];
    const gy = hit.y + hit.normal[1];
    const gz = hit.z + hit.normal[2];
    const cellFree = this.world.get(gx, gy, gz) === 0;
    this.ghost.position.set(gx + 0.5, gy + 0.5, gz + 0.5);
    this.ghost.visible = cellFree && hit.normal.some((n) => n !== 0);
    this.ghost.updateMatrixWorld();
  }

  clearTarget() {
    this.target = null;
    this.highlight.visible = false;
    this.ghost.visible = false;
  }

  // Break the targeted block; the caller decides what it drops and plays the sound.
  breakTarget() {
    const hit = this.world.raycast(this.eyePosition(), this.aimDirection(), PLAYER.reach);
    if (!hit) return null;
    const before = this.world.get(hit.x, hit.y, hit.z);
    const def = BLOCKS[before];
    if (def?.protected) return { ...hit, id: before, protected: true };
    this.world.set(hit.x, hit.y, hit.z, 0);
    this.updateTarget();
    return { ...hit, id: before };
  }

  placeTarget(id) {
    const hit = this.world.raycast(this.eyePosition(), this.aimDirection(), PLAYER.reach);
    if (!hit) return null;
    const x = hit.x + hit.normal[0];
    const y = hit.y + hit.normal[1];
    const z = hit.z + hit.normal[2];
    if (!this.world.inside(x, y, z)) return null;
    if (this.world.get(x, y, z) !== 0) return null;

    const hw = PLAYER.halfWidth;
    const playerMin = { x: this.position.x - hw, y: this.position.y, z: this.position.z - hw };
    const playerMax = { x: this.position.x + hw, y: this.position.y + PLAYER.height, z: this.position.z + hw };
    const overlapsPlayer =
      x + 1 > playerMin.x && x < playerMax.x &&
      y + 1 > playerMin.y && y < playerMax.y &&
      z + 1 > playerMin.z && z < playerMax.z;
    if (overlapsPlayer) return null;

    this.world.set(x, y, z, id);
    this.updateTarget();
    return { x, y, z };
  }
}
