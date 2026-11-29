import * as THREE from '../vendor/three.min.js';

export class Player {
  constructor(camera, world) {
    this.camera = camera;
    this.world = world;
    this.pos = new THREE.Vector3(-20, 3, 0);
    this.vel = new THREE.Vector3(0,0,0);
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.lives = 3;
    this.spawn = new THREE.Vector3(-20, 3, 0);
    this.height = 1.7;
    this.radius = 0.3;
    this.dead = false;
  }

  setSpawn(x,y,z){ this.spawn.set(x,y,z); }

  applyLook(dx, dy) {
    this.yaw -= dx * 0.002;
    this.pitch -= dy * 0.002;
    this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch));
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }

  update(dt, input, world) {
    this.world = world;
    const speed = 6;
    // movement direction
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    // careful: standard: forward = -z. We'll use yaw
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const move = new THREE.Vector3();
    if (input.keys['w']) move.add(forward);
    if (input.keys['s']) move.sub(forward);
    if (input.keys['a']) move.sub(right);
    if (input.keys['d']) move.add(right);
    if (move.lengthSq() > 0) move.normalize().multiplyScalar(speed);
    this.vel.x = move.x;
    this.vel.z = move.z;

    // gravity
    if (!this.onGround) this.vel.y -= 24*dt;
    else if (this.vel.y < 0) this.vel.y = 0;

    // jump
    if (input.consumeJump() && this.onGround) {
      this.vel.y = 9;
      this.onGround = false;
    }

    // integrate with collision
    this._moveAxis('x', this.vel.x*dt, world);
    this._moveAxis('z', this.vel.z*dt, world);
    this._moveAxis('y', this.vel.y*dt, world);

    // ground check
    this.onGround = world.collides(this.pos.x, this.pos.y - 0.05, this.pos.z, this.radius, 0.1);
    // actually check block below feet
    if (world.get(Math.floor(this.pos.x), Math.floor(this.pos.y - 0.1), Math.floor(this.pos.z)) !== 0) this.onGround = true;
    else this.onGround = false;

    // fall off
    if (this.pos.y < -20) {
      this.respawn();
    }

    this.camera.position.set(this.pos.x, this.pos.y + 1.6, this.pos.z);
  }

  _moveAxis(axis, delta, world) {
    this.pos[axis] += delta;
    if (world.collides(this.pos.x, this.pos.y, this.pos.z, this.radius, this.height)) {
      this.pos[axis] -= delta;
      if (axis === 'y' && delta < 0) this.onGround = true;
      if (axis === 'y') this.vel.y = 0;
    }
  }

  respawn() {
    this.lives--;
    this.pos.copy(this.spawn);
    this.vel.set(0,0,0);
  }
}
