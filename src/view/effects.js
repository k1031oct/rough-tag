// 土煙、命中の星、葉っぱ、水しぶき。
import * as THREE from 'three';
import { starGeometry } from './shapes.js';

const POOL = 150;

// 固有犯則などの粒。colors から選び、flat は [幅, 高さ, 奥行き] のつぶし方
const CHIPS = {
  dirt: { colors: ['#8a5a34', '#a8743f', '#6b4424'], flat: [1, 0.8, 1], y: 6, up: 130, out: 95, g: 380, size: 4.6 },
  feather: { colors: ['#223c78', '#4d5c8e', '#101a38'], flat: [0.5, 0.16, 1.7], y: 40, up: 55, out: 75, g: 55, size: 5.4, life: 1, sway: 1 },
  spark: { colors: ['#ff8a3c', '#ffd23f', '#ff5a2b'], flat: [0.55, 0.55, 1.5], y: 24, up: 70, out: 130, g: 200, size: 3.6 },
  streak: { colors: ['#ff3d4f', '#ff8d97', '#ffffff'], flat: [0.4, 0.4, 4.6], y: 14, up: 4, out: 6, g: 0, size: 3.8, life: 0.4 },
  shout: { colors: ['#ffb27a', '#ffe0a8', '#ffffff'], flat: [0.5, 0.5, 2.6], y: 34, up: 30, out: 230, g: 60, size: 3.6, life: 0.45 },
  confetti: { colors: ['#ff5a6b', '#ffd23f', '#5fd18a', '#6fb4f0', '#ffffff'], flat: [0.9, 0.12, 0.55], y: 150, up: -14, out: 14, g: 26, size: 4.2, life: 2.6, sway: 1 },
  stink: { colors: ['#9a5fd0', '#c79af0', '#7a45b0'], flat: [1, 1, 1], y: 26, up: 60, out: 80, g: 10, size: 7, life: 0.7 },
};

export function createEffects() {
  const group = new THREE.Group();
  const puff = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ color: '#fff0d2', roughness: 1, transparent: true, opacity: 0.8 }), POOL);
  const star = new THREE.InstancedMesh(starGeometry(1), new THREE.MeshStandardMaterial({ color: '#ffe04a', roughness: 0.35, emissive: '#ffb400', emissiveIntensity: 0.55 }), POOL);
  const leaf = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 6), new THREE.MeshStandardMaterial({ color: '#7cc764', roughness: 1, side: THREE.DoubleSide }), POOL);
  const drop = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#9adcf7', roughness: 0.15 }), POOL);
  const chip = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }), POOL);
  chip.setColorAt(0, new THREE.Color());
  const tone = new THREE.Color();
  const flat = new THREE.Vector3();
  const all = [puff, star, leaf, drop, chip];
  for (const m of all) {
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
    dust(x, z, n = 8, power = 1, base = 0) {
      for (let i = 0; i < n; i++) live.push({ mesh: puff, x: x + r(10), y: base + 4, z: z + r(10), vx: r(110) * power, vy: 20 + Math.random() * 45, vz: r(110) * power, g: 60, age: 0, life: 0.45 + Math.random() * 0.3, size: 5 + Math.random() * 5, spin: 0 });
    },
    // 葉っぱや水しぶき
    splash(x, z, look, n = 12) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.28;
        live.push({ mesh: look === 'leaf' ? leaf : drop, x: x + r(16), y: look === 'leaf' ? 30 : 3, z: z + r(16), vx: Math.cos(a) * 70, vy: 60 + Math.random() * 70, vz: Math.sin(a) * 70, g: look === 'leaf' ? 150 : 300, age: 0, life: 0.55 + Math.random() * 0.3, size: 3 + Math.random() * 2.5, spin: r(16), sway: look === 'leaf' ? 0.8 : 0, beat: Math.random() * 6.28 });
      }
    },
    // look: CHIPS の種類。face を渡すと、その向きにそろえて伸ばす
    chips(x, z, look, n = 10, base = 0, face = null) {
      const c = CHIPS[look];
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.28;
        const v = c.out * (0.4 + Math.random() * 0.8);
        live.push({ mesh: chip, flat: c.flat, tint: c.colors[Math.floor(Math.random() * c.colors.length)], yaw: face ? Math.atan2(face.x, face.y) : a, x: x + r(18), y: base + c.y + r(12), z: z + r(18), vx: Math.cos(a) * v, vy: c.up * (0.5 + Math.random()), vz: Math.sin(a) * v, g: c.g, age: 0, life: (c.life ?? 0.6) * (0.8 + Math.random() * 0.5), size: c.size * (0.7 + Math.random() * 0.6), spin: face ? 0 : r(12), sway: c.sway ?? 0, beat: Math.random() * 6.28 });
      }
    },
    // 向き face の方へ砂をまく
    sand(x, z, face, n = 26) {
      for (let i = 0; i < n; i++) {
        const a = Math.atan2(face.y, face.x) + r(1.1);
        const v = n > 1 ? 120 + Math.random() * 130 : 30;
        live.push({ mesh: puff, x: x + face.x * 14, y: n > 1 ? 14 : 48, z: z + face.y * 14, vx: Math.cos(a) * v, vy: 40 + Math.random() * 70, vz: Math.sin(a) * v, g: 170, age: 0, life: 0.5 + Math.random() * 0.25, size: 2.5 + Math.random() * 3.5, spin: 0 });
      }
    },
    burst(x, z, base = 0) {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        live.push({ mesh: star, x, y: base + 38, z, vx: Math.cos(a) * 95, vy: 70 + r(60), vz: Math.sin(a) * 95, g: 230, age: 0, life: 0.6, size: 5 + Math.random() * 3, spin: r(14) });
      }
    },
    update(dt) {
      live = live.filter((p) => (p.age += dt) < p.life).slice(-POOL);
      for (const m of all) m.count = 0;
      for (const p of live) {
        p.vy -= p.g * dt;
        // 紙ふぶき・羽根・葉は、空気に乗って左右に滑りながら落ちる。横へ滑る間は沈まず、向きを変えるときに沈む
        const swing = p.sway ? Math.sin(p.age * 5.5 + p.beat) : 0;
        if (p.sway) {
          const drag = Math.exp(-2.2 * p.sway * dt);
          [p.vx, p.vz, p.vy] = [p.vx * drag, p.vz * drag, Math.max(-60, p.vy)];
        }
        const slide = p.sway ? Math.cos(p.age * 5.5 + p.beat) : 0;
        p.x += (p.vx + slide * 42 * (p.sway ?? 0)) * dt;
        p.y = Math.max(2, p.y + p.vy * (p.sway && p.vy < 0 ? 0.35 + swing * swing : 1) * dt);
        p.z += p.vz * dt;
        const k = p.age / p.life;
        o.position.set(p.x, p.y, p.z);
        o.rotation.set(-0.7, 0, p.spin * p.age);
        o.scale.setScalar(p.size * (k < 0.25 ? 0.4 + k * 2.4 : (1 - k) / 0.75));
        if (p.flat) {
          o.rotation.set(p.spin * p.age * 0.6, p.yaw, p.spin * p.age);
          o.scale.multiply(flat.fromArray(p.flat));
          if (p.sway) o.rotation.set(-0.4 + slide * 0.5, p.yaw + p.spin * p.age * 0.25, swing * 1.1); // 傾いた方へ滑る
          chip.setColorAt(chip.count, tone.set(p.tint));
        }
        o.updateMatrix();
        p.mesh.setMatrixAt(p.mesh.count++, o.matrix);
      }
      for (const m of all) m.instanceMatrix.needsUpdate = true;
      chip.instanceColor.needsUpdate = true;
    },
  };
}
