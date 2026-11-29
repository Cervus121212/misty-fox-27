import * as THREE from '../vendor/three.min.js';

export class Particles {
  constructor(scene) {
    this.scene = scene;
    this.groups = [];
  }
  burst(pos, color, count=12) {
    const geo = new THREE.BufferGeometry();
    const arr = new Float32Array(count*3);
    const vel = [];
    for (let i=0;i<count;i++){
      arr[i*3]=pos.x; arr[i*3+1]=pos.y; arr[i*3+2]=pos.z;
      vel.push({x:(Math.random()-0.5)*4, y:Math.random()*4+1, z:(Math.random()-0.5)*4});
    }
    geo.setAttribute('position', new THREE.BufferAttribute(arr,3));
    const mat = new THREE.PointsMaterial({ color, size: 0.12, transparent:true, opacity:1 });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    this.groups.push({ pts, vel, life: 0.6, max:0.6 });
  }
  update(dt) {
    for (let i=this.groups.length-1;i>=0;i--){
      const g = this.groups[i];
      g.life -= dt;
      const pos = g.pts.geometry.attributes.position.array;
      for (let j=0;j<g.vel.length;j++){
        pos[j*3] += g.vel[j].x*dt;
        pos[j*3+1] += g.vel[j].y*dt;
        pos[j*3+2] += g.vel[j].z*dt;
        g.vel[j].y -= 9.8*dt;
      }
      g.pts.geometry.attributes.position.needsUpdate = true;
      g.pts.material.opacity = Math.max(0, g.life/g.max);
      if (g.life <= 0) {
        this.scene.remove(g.pts);
        g.pts.geometry.dispose();
        g.pts.material.dispose();
        this.groups.splice(i,1);
      }
    }
  }
}
