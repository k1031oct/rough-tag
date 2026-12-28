// 校庭の3D表示。ロジックの平面 (x, y) を、そのまま3Dの地面 (x, z) に置く。
// 障害物の足元は当たり判定の矩形と一致させ、tall のものはホー先生の目より高くする。
import * as THREE from 'three';
import { createRng } from '../logic/rng.js';
import { topAt } from '../logic/geometry.js';
import { concealed } from '../logic/terrain.js';
import { coat, gloss, matte } from './materials.js';
import { ball, box, merge, ring, tube, cone } from './shapes.js';

function solid(geometry, material) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = m.receiveShadow = true;
  return m;
}

function groundTexture(stage) {
  const b = stage.bounds;
  const S = 2;
  const cv = document.createElement('canvas');
  cv.width = b.w * S;
  cv.height = b.h * S;
  const c = cv.getContext('2d');
  c.scale(S, S);
  const rng = createRng(7);
  c.fillStyle = '#e2bd80';
  c.fillRect(0, 0, b.w, b.h);
  for (let i = 0; i < 90; i++) { // 大きな色むら
    const [x, y, r] = [rng() * b.w, rng() * b.h, 40 + rng() * 90];
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    const tone = rng() < 0.5 ? '255,226,170' : '190,140,80';
    g.addColorStop(0, `rgba(${tone},0.16)`);
    g.addColorStop(1, `rgba(${tone},0)`);
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 9000; i++) { // 砂粒
    c.fillStyle = rng() < 0.5 ? 'rgba(255,238,200,0.5)' : 'rgba(150,105,60,0.28)';
    const s = 0.5 + rng() * 1.1;
    c.fillRect(rng() * b.w, rng() * b.h, s, s);
  }
  c.strokeStyle = 'rgba(255,255,255,0.75)';
  c.lineWidth = 5;
  c.beginPath();
  c.roundRect(44, 40, b.w - 88, b.h - 80, 150);
  c.stroke();
  // 巡回路：踏みならされた土と、先生の足あと
  const path = stage.patrol.map(([x, y]) => [x - b.x, y - b.y]);
  c.lineJoin = 'round';
  c.beginPath();
  path.forEach(([x, y]) => c.lineTo(x, y));
  c.closePath();
  c.strokeStyle = 'rgba(150,100,50,0.17)';
  c.lineWidth = 20;
  c.stroke();
  c.fillStyle = 'rgba(70,95,60,0.5)';
  path.forEach(([x, y], i) => {
    const [x2, y2] = path[(i + 1) % path.length];
    const l = Math.hypot(x2 - x, y2 - y);
    const a = Math.atan2(y2 - y, x2 - x);
    for (let d = 10, k = 0; d < l - 4; d += 15, k++) {
      c.save();
      c.translate(x + Math.cos(a) * d, y + Math.sin(a) * d);
      c.rotate(a);
      for (const t of [-0.5, 0, 0.5]) { // 三本指
        c.save();
        c.translate(0, k % 2 ? 5 : -5);
        c.rotate(t);
        c.fillRect(0, -0.8, 6, 1.6);
        c.restore();
      }
      c.restore();
    }
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// 坂の上面に張る板と、左右のふち
function plank(o, w, d, color, thick, inset = 0) {
  const { axis, from, to } = o.rise;
  const run = axis === 'x' ? w : d;
  const len = Math.hypot(run, to - from);
  const tilt = (Math.atan2(to - from, run) * 180) / Math.PI;
  const y = (from + to) / 2 - thick / 2;
  return axis === 'x'
    ? box(color, [len, thick, d - inset], [0, y, 0], [0, 0, tilt], 1)
    : box(color, [w - inset, thick, len], [0, y, 0], [-tilt, 0, 0], 1);
}
function rails(o, w, d, color, height) {
  const across = o.rise.axis === 'x' ? d : w;
  return [-1, 1].map((s) => {
    const g = plank(o, w, d, color, height, across - 3);
    const shift = s * (across / 2 - 1.5);
    return g.translate(o.rise.axis === 'x' ? 0 : shift, height, o.rise.axis === 'x' ? shift : 0);
  });
}

const BUILD = {
  shed(o, w, d) {
    const wall = [box('#c3cedb', [w, 46, d], [0, 23, 0], undefined, 2)];
    for (let x = -w / 2 + 7; x < w / 2 - 3; x += 9) wall.push(box('#a9b6c8', [2, 42, 1.4], [x, 23, d / 2 + 0.2]));
    wall.push(box('#6f7f99', [38, 34, 2], [0, 17, d / 2 + 0.6], undefined, 0.8), box('#4b5872', [1.5, 32, 1], [0, 17, d / 2 + 2]));
    wall.push(box('#e8edf4', [3, 7, 2], [-5, 17, d / 2 + 2]), box('#e8edf4', [3, 7, 2], [5, 17, d / 2 + 2]));
    const pitch = Math.atan2(16, d / 2 + 3);
    const len = Math.hypot(16, d / 2 + 3) + 2;
    for (const s of [1, -1]) {
      wall.push(box(s > 0 ? '#d9584a' : '#c94c40', [w + 8, 5, len], [0, 53, (s * (d / 2 + 3)) / 2], [(s * pitch * 180) / Math.PI, 0, 0], 1.6));
      for (let x = -w / 2; x <= w / 2; x += 13) {
        wall.push(box('#ee7a68', [2.6, 6.4, len], [x, 53.4, (s * (d / 2 + 3)) / 2], [(s * pitch * 180) / Math.PI, 0, 0], 1));
      }
    }
    wall.push(box('#a83a32', [w + 9, 5, 6], [0, 62, 0], undefined, 2));
    return { matte: wall };
  },
  hedge(o, w, d) {
    const leaf = [box('#4f9d48', [w, 50, d], [0, 25, 0], undefined, 8)];
    const flowers = [];
    const rng = createRng(o.x);
    for (let i = 0; i < 14; i++) {
      const at = [(rng() - 0.5) * (w - 12), 50.5, (rng() - 0.5) * (d - 12)];
      flowers.push(ball(i % 3 ? '#ffffff' : '#ff9fb2', [2.6, 1.8, 2.6], at, undefined, 8));
    }
    return { leaf, matte: flowers };
  },
  tree(o, w, d) {
    return {
      matte: [
        box('#c98a5a', [w, 16, d], [0, 8, 0], undefined, 3), box('#6d4a30', [w - 8, 2, d - 8], [0, 16, 0]),
        tube('#8a5c3b', 9, 12, 36, [0, 32, 0]), tube('#8a5c3b', 4, 5, 20, [9, 44, 2], [0, 0, -40]),
      ],
      leaf: [
        ball('#58a94c', [30, 25, 27], [0, 66, 0]), ball('#6cbb58', [19, 16, 18], [-9, 84, -2]),
        ball('#63b152', [18, 15, 17], [16, 76, 4]), ball('#4d9b46', [17, 14, 16], [-18, 60, 8]),
      ],
    };
  },
  gym(o, w, d) {
    const p = [];
    const xs = [0, 1, 2, 3].map((i) => -w / 2 + 3 + (i * (w - 6)) / 3);
    const zs = [-d / 2 + 3, 0, d / 2 - 3];
    for (const x of xs) for (const z of zs) p.push(tube(z ? '#3b86cf' : '#58a5e4', 2.4, 2.4, 50, [x, 25, z]), ball('#ffd04a', [3.4, 3.4, 3.4], [x, 50, z], undefined, 10));
    for (const y of [26, 48]) {
      for (const z of zs) p.push(tube('#f3b53a', 2, 2, w - 6, [0, y, z], [0, 0, 90]));
      for (const x of xs) p.push(tube('#e8604f', 2, 2, d - 6, [x, y, 0], [90, 0, 0]));
    }
    return { gloss: p };
  },
  // 坂道：断面が三角の土台。o.rise の向きに合わせて高い側が決まる
  ramp(o, w, d) {
    const n = 6;
    const p = [];
    for (let i = 0; i < n; i++) {
      const [x, z] = o.rise.axis === 'x' ? [-w / 2 + (w * (i + 0.5)) / n, 0] : [0, -d / 2 + (d * (i + 0.5)) / n];
      const h = Math.max(1, topAt(o, o.x + w / 2 + x, o.y + d / 2 + z));
      p.push(box('#a87848', o.rise.axis === 'x' ? [w / n, h - 1, d - 3] : [w - 3, h - 1, d / n], [x, (h - 1) / 2, z]));
    }
    p.push(plank(o, w, d, '#d8a468', 3), ...rails(o, w, d, '#f6bd41', 3));
    return { matte: p };
  },
  chute(o, w, d) {
    const p = [plank(o, w, d, '#ff9a4d', 3), ...rails(o, w, d, '#ff6f61', 9)];
    for (const k of [0.25, 0.6]) { // 支柱
      const [x, z] = o.rise.axis === 'x' ? [-w / 2 + w * k, 0] : [0, -d / 2 + d * k];
      const h = topAt(o, o.x + w / 2 + x, o.y + d / 2 + z);
      for (const s of [-1, 1]) p.push(tube('#3b86cf', 2, 2, h, o.rise.axis === 'x' ? [x, h / 2, s * (d / 2 - 3)] : [s * (w / 2 - 3), h / 2, z]));
    }
    return { gloss: p };
  },
  podium(o, w, d) {
    const h = o.top;
    return { matte: [
      box('#e9edf3', [w, h - 4, d], [0, (h - 4) / 2, 0], undefined, 2.5), box('#5fa8e8', [w + 3, 5, d + 3], [0, h - 2.5, 0], undefined, 2),
      ball('#ffd04a', [9, 9, 1.4], [0, h / 2 - 2, d / 2], undefined, 20),
    ] };
  },
  // 回る遊具：丸い籠。回転は createStage の update で付ける
  spinner(o, w) {
    const r = w / 2;
    const p = [tube('#6f7f99', 3.4, 3.4, o.top + 8, [0, (o.top + 8) / 2, 0]), ball('#ffd04a', [5, 5, 5], [0, o.top + 9, 0])];
    ['#ef5b50', '#f6bd41', '#4f9be6', '#5fc48a', '#ef5b50', '#f6bd41', '#4f9be6', '#5fc48a'].forEach((c, i) => {
      const a = (i * Math.PI) / 4;
      p.push(tube(c, 2.2, 2.2, o.top - 6, [Math.cos(a) * (r - 2), o.top / 2 + 1, Math.sin(a) * (r - 2)]));
    });
    for (const y of [5, o.top / 2, o.top - 2]) p.push(ring('#f4f6fa', r - 2, 2.2, [0, y, 0], [90, 0, 0]));
    for (const a of [0, 45, 90, 135]) p.push(tube('#f4f6fa', 1.6, 1.6, w - 4, [0, o.top - 2, 0], [90, a, 0]));
    return { gloss: p };
  },
  tires(o, w, d) {
    const n = Math.round(w / 32);
    const p = [];
    const colors = ['#ef5b50', '#f6bd41', '#4f9be6'];
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w / n) * (i + 0.5);
      const r = w / n / 2 - 5;
      p.push(ring('#3b3645', r, 5, [x, 5, 0], [90, 0, 0], [1, (d / 2) / (r + 5), 1]));
      p.push(ring(colors[i % 3], r, 5, [x, 13.5, 0], [90, 0, 0], [1, (d / 2) / (r + 5), 1]));
    }
    return { gloss: p };
  },
  flowers(o, w, d) {
    const p = [box('#b96f45', [w, 11, d], [0, 5.5, 0], undefined, 2.5), box('#5d3f2b', [w - 7, 2, d - 7], [0, 10.6, 0])];
    const rng = createRng(3);
    for (let x = -w / 2 + 9; x < w / 2 - 5; x += 9) {
      for (const z of [-5, 5]) {
        const [px, pz, h] = [x + rng() * 3, z + rng() * 2, 17 + rng() * 5];
        p.push(tube('#4c9a4a', 0.8, 0.8, h - 10, [px, (h + 10) / 2, pz], undefined, undefined, 5));
        const col = ['#ff7f98', '#ffd84d', '#ffffff', '#c08bff'][Math.floor(rng() * 4)];
        for (let k = 0; k < 5; k++) p.push(ball(col, [2, 1.1, 2], [px + Math.cos(k * 1.257) * 2.3, h, pz + Math.sin(k * 1.257) * 2.3], undefined, 6));
        p.push(ball('#ffb52e', [1.4, 1.4, 1.4], [px, h + 0.6, pz], undefined, 6));
      }
    }
    return { matte: p };
  },
};

const foliage = () => coat({ base: 'leaf', rim: 0.25, bump: 3 });

function buildObstacle(o) {
  const group = new THREE.Group();
  group.position.set(o.x + o.w / 2, 0, o.y + o.h / 2);
  const parts = BUILD[o.kind](o, o.w, o.h);
  if (parts.matte) group.add(solid(merge(parts.matte), matte()));
  if (parts.gloss) group.add(solid(merge(parts.gloss), gloss({ roughness: 0.35 })));
  if (parts.leaf) group.add(solid(merge(parts.leaf), foliage()));
  const bounds = new THREE.Box3().setFromObject(group);
  return { o, group, bounds, fade: 1 };
}

// 通り抜けられる場所。茂みは頭が隠れる高さで、水たまりは地面に平らに置く
function buildZone(z) {
  const group = new THREE.Group();
  if (z.kind === 'puddle') {
    for (const [k, y, color, opacity] of [[1.08, 0.3, '#a97f4c', 0.8], [1, 0.45, '#6fc3ec', 0.92], [0.55, 0.6, '#d3f1ff', 0.5]]) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshStandardMaterial({ color, roughness: 0.12, transparent: true, opacity, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.scale.set(z.rx * k, z.ry * k, 1);
      m.position.set(z.x - (k < 1 ? z.rx * 0.25 : 0), y, z.y - (k < 1 ? z.ry * 0.25 : 0));
      m.receiveShadow = true;
      group.add(m);
    }
    return { z, group };
  }
  const rng = createRng(Math.round(z.x));
  const leaf = [];
  const cols = Math.max(2, Math.round(z.w / 20));
  const rows = Math.max(2, Math.round(z.h / 20));
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const s = 13 + rng() * 4;
      const [x, y] = [-z.w / 2 + 11 + (i * (z.w - 22)) / (cols - 1), -z.h / 2 + 11 + (j * (z.h - 22)) / (rows - 1)];
      leaf.push(ball(rng() < 0.5 ? '#7cc764' : '#92d676', [s, 22 + rng() * 9, s], [x + rng() * 3, 18, y + rng() * 3], undefined, 14));
    }
  }
  group.position.set(z.x + z.w / 2, 0, z.y + z.h / 2);
  const mesh = solid(merge(leaf), foliage());
  mesh.material.transparent = true;
  group.add(mesh);
  return { z, group, mesh, shake: 0 };
}

function surroundings(b) {
  const group = new THREE.Group();
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200), new THREE.MeshStandardMaterial({ color: '#79b65c', roughness: 1 }));
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(b.x + b.w / 2, -1.5, b.y + b.h / 2);
  grass.receiveShadow = true;
  group.add(grass);

  // 柵。手前側は低くして場内を隠さない
  const p = [];
  const post = (x, z, h) => p.push(box('#b98055', [6, h, 6], [x, h / 2, z], undefined, 1.5), ball('#d9a273', [3.4, 2.4, 3.4], [x, h, z], undefined, 8));
  const [l, r, t, bt] = [b.x - 5, b.x + b.w + 5, b.y - 5, b.y + b.h + 5];
  for (let i = 0; i <= 24; i++) { post(l + ((r - l) * i) / 24, t, 26); post(l + ((r - l) * i) / 24, bt, 13); }
  for (let i = 1; i < 12; i++) { post(l, t + ((bt - t) * i) / 12, 22); post(r, t + ((bt - t) * i) / 12, 22); }
  const cx = (l + r) / 2;
  const cz = (t + bt) / 2;
  for (const y of [9, 19]) {
    p.push(box('#cf9767', [r - l, 4, 2.5], [cx, y, t], undefined, 1));
    for (const x of [l, r]) p.push(box('#cf9767', [2.5, 4, bt - t], [x, y * 0.85, cz], undefined, 1));
  }
  p.push(box('#cf9767', [r - l, 4, 2.5], [cx, 8, bt], undefined, 1));

  // 奥の校舎
  p.push(box('#f3e3c6', [620, 150, 90], [cx, 75, t - 150], undefined, 4), box('#b9573f', [640, 12, 104], [cx, 154, t - 150], undefined, 4));
  p.push(box('#f7ecd6', [110, 190, 100], [cx, 95, t - 146], undefined, 4), cone('#b9573f', 84, 46, [cx, 212, t - 146], [0, 45, 0], undefined, 4));
  for (let i = -6; i <= 6; i++) if (i) for (const y of [38, 88]) p.push(box('#7fb4d8', [28, 30, 3], [cx + i * 44 + Math.sign(i) * 22, y, t - 104], undefined, 1));
  group.add(solid(merge(p), matte()));

  // まわりの木と茂み。どちらを向いているか分かるよう、奥は校舎、手前は並木、左右は茂みにする
  const rng = createRng(11);
  const bush = [];
  const trunk = [];
  const crown = [];
  for (let i = 0; i < 46; i++) {
    const side = i % 2;
    const x = side ? l - 110 - rng() * 330 : r + 110 + rng() * 330;
    const z = t - 160 + rng() * (bt - t + 380);
    const s = 18 + rng() * 26;
    bush.push(ball(rng() < 0.5 ? '#569c49' : '#66ad52', [s * 1.2, s, s], [x, s * 0.6, z], undefined, 14));
  }
  for (let i = 0; i < 15; i++) {
    const [x, z] = [l - 60 + ((r - l + 120) * i) / 14, bt + 135 + rng() * 70];
    const s = 34 + rng() * 14;
    trunk.push(tube('#8a5c3b', 8, 11, 60, [x, 30, z]));
    crown.push(ball('#5aa64c', [s, s * 1.1, s], [x, 78, z], undefined, 16), ball('#74bd5c', [s * 0.6, s * 0.6, s * 0.6], [x - 8, 108, z], undefined, 14));
  }
  const front = new THREE.Group(); // 手前の並木（タイトル画面では隠す）
  front.add(solid(merge(crown), foliage()), solid(merge(trunk), matte()));
  group.add(solid(merge(bush), foliage()), front);

  // 遠くの丘と空
  const hills = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    hills.push(ball(i % 2 ? '#8cc77a' : '#7dba74', [420, 120 + (i % 3) * 50, 260], [cx + Math.cos(a) * 1750, -20, cz + Math.sin(a) * 1500], [0, 90 - (a * 180) / Math.PI, 0], 20));
  }
  group.add(new THREE.Mesh(merge(hills), matte()));
  const sky = new THREE.SphereGeometry(2600, 24, 16);
  const [low, high] = [new THREE.Color('#d9f0f7'), new THREE.Color('#5fb4ea')];
  const tint = [];
  for (let i = 0; i < sky.attributes.position.count; i++) {
    const c = low.clone().lerp(high, Math.min(1, Math.max(0, sky.attributes.position.getY(i) / 1500)));
    tint.push(c.r, c.g, c.b);
  }
  sky.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  const dome = new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, toneMapped: false }));
  dome.position.set(cx, 0, cz);
  group.add(dome);
  return { group, front };
}

export function createStage(stage) {
  const b = stage.bounds;
  const group = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(b.w, b.h), new THREE.MeshStandardMaterial({ map: groundTexture(stage), roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(b.x + b.w / 2, 0, b.y + b.h / 2);
  floor.receiveShadow = true;
  const around = surroundings(b);
  group.add(floor, around.group);
  const obstacles = stage.obstacles.map((o) => buildObstacle(o));
  const zones = (stage.zones ?? []).map(buildZone);
  for (const o of [...obstacles, ...zones]) group.add(o.group);
  let time = 0;

  const ray = new THREE.Ray();
  const hit = new THREE.Vector3();
  return {
    group,
    front: around.front,
    obstacles,
    // カメラとプレイヤーの間に入った障害物を透かす。ほかのキャラが隠れている分は透かさない
    update(points, camera, dt, actors = []) {
      time += dt;
      for (const { o, group: g } of obstacles) if (o.spin) g.rotation.y = -time * 3.2;
      for (const q of zones) {
        if (!q.mesh) continue;
        // 自分が入っている茂みは透かす。だれかが動いていれば葉が揺れ、長居すると大きく揺れる
        const inside = actors.filter((a) => a.zone === 'bush' && a.x >= q.z.x && a.x <= q.z.x + q.z.w && a.y >= q.z.y && a.y <= q.z.y + q.z.h);
        const stir = inside.some((a) => !concealed(a)) ? 1 : inside.some((a) => a.moving) ? 0.5 : 0;
        q.shake += (stir - q.shake) * Math.min(1, dt * 6);
        q.group.rotation.z = Math.sin(time * 27) * 0.05 * q.shake;
        q.group.scale.y = 1 + Math.sin(time * 21) * 0.05 * q.shake;
        q.mesh.material.opacity += ((inside.some((a) => a.isPlayer) ? 0.45 : 1) - q.mesh.material.opacity) * Math.min(1, dt * 9);
      }
      for (const ob of obstacles) {
        const covers = points.some((p) => {
          ray.origin.set(p.x, 30 + (p.z ?? 0), p.y);
          ray.direction.copy(camera.position).sub(ray.origin);
          const reach = ray.direction.length();
          ray.direction.normalize();
          return ray.intersectBox(ob.bounds, hit) !== null && hit.distanceTo(ray.origin) < reach;
        });
        ob.fade += ((covers ? 0.28 : 1) - ob.fade) * Math.min(1, dt * 9);
        for (const m of ob.group.children) {
          const clear = ob.fade < 0.98;
          if (m.material.transparent !== clear) m.material.needsUpdate = true; // 描画の準備をやり直さないと、不透明のまま残ることがある
          m.material.transparent = clear;
          m.material.opacity = m.material.transparent ? ob.fade : 1;
        }
      }
    },
  };
}
