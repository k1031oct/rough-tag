// 土煙と命中の星。
import * as THREE from 'three';
import { starGeometry } from './shapes.js';

const POOL = 90;

export function createEffects() {
  const group = new THREE.Group();
  const puff = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ color: '#fff0d2', roughness: 1, transparent: true, opacity: 0.8 }), POOL);
  const star = new THREE.InstancedMesh(starGeometry(1), new THREE.MeshStandardMaterial({ color: '#ffe04a', roughness: 0.35, emissive: '#ffb400', emissiveIntensity: 0.55 }), POOL);
  for (const m of [puff, star]) {
    m.frustumCulled = false;
    m.count = 0;
    group.add(m);
  }
  let live = [];
  const o = new THREE.Object3D();
  const r = (s) => (Math.random() - 0.5) * s;

  return {
    group,
    reset() { live = []; },
    dust(x, z, n = 8, power = 1) {
      for (let i = 0; i < n; i++) live.push({ mesh: puff, x: x + r(10), y: 4, z: z + r(10), vx: r(110) * power, vy: 20 + Math.random() * 45, vz: r(110) * power, g: 60, age: 0, life: 0.45 + Math.random() * 0.3, size: 5 + Math.random() * 5, spin: 0 });
    },
    // 向き face の方へ砂をまく
    sand(x, z, face, n = 26) {
      for (let i = 0; i < n; i++) {
        const a = Math.atan2(face.y, face.x) + r(1.1);
        const v = n > 1 ? 120 + Math.random() * 130 : 30;
        live.push({ mesh: puff, x: x + face.x * 14, y: n > 1 ? 14 : 48, z: z + face.y * 14, vx: Math.cos(a) * v, vy: 40 + Math.random() * 70, vz: Math.sin(a) * v, g: 170, age: 0, life: 0.5 + Math.random() * 0.25, size: 2.5 + Math.random() * 3.5, spin: 0 });
      }
    },
    burst(x, z) {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        live.push({ mesh: star, x, y: 42, z, vx: Math.cos(a) * 95, vy: 70 + r(60), vz: Math.sin(a) * 95, g: 230, age: 0, life: 0.6, size: 5 + Math.random() * 3, spin: r(14) });
      }
    },
    update(dt) {
      live = live.filter((p) => (p.age += dt) < p.life).slice(-POOL);
      puff.count = star.count = 0;
      for (const p of live) {
        p.vy -= p.g * dt;
        p.x += p.vx * dt;
        p.y = Math.max(2, p.y + p.vy * dt);
        p.z += p.vz * dt;
        const k = p.age / p.life;
        o.position.set(p.x, p.y, p.z);
        o.rotation.set(-0.7, 0, p.spin * p.age);
        o.scale.setScalar(p.size * (k < 0.25 ? 0.4 + k * 2.4 : (1 - k) / 0.75));
        o.updateMatrix();
        p.mesh.setMatrixAt(p.mesh.count++, o.matrix);
      }
      puff.instanceMatrix.needsUpdate = star.instanceMatrix.needsUpdate = true;
    },
  };
}
