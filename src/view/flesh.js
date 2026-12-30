// 体の造形。骨（関節）を先に決め、そのまわりに肉を付けて、胴・手足・しっぽをひと続きの1枚の皮にする。
// 肉は、骨に沿わせた玉（ellipsoid）と先細りの筒（cone）を、粘土のようになだらかにつないだ曲面。
// 皮の頂点は近くの骨に引かれるので、関節を回すと、付け根がやわらかく曲がる。
import * as THREE from 'three';
import { TILE } from './textures.js';
import { dye } from './shapes.js';
import { blend, reach } from './sculpt.js';

const { abs, min, max, sqrt, hypot, PI, round, atan2, ceil } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const D = PI / 180;
const FINE = 1.7; // 網目の細かさ

/* ---- 骨 ---- */

// 骨組み：[名前, 親, 位置, 作るときに開いておく角度]。side が付く骨は左右に1本ずつ（右 R が x の正）
// 腕は、開いた姿で肉を付ける。下ろしたまま作ると、脇が胴とくっついてしまう
function skeleton({ arm, leg, tail = [] }) {
  const list = [
    { name: 'hips', at: [0, 8.5, -0.4] },
    { name: 'chest', at: [0, 15, 0] },
    { name: 'arm', pair: true, at: arm.at, open: arm.open ?? 1 },
    { name: 'hand', pair: true, parent: 'arm', at: arm.wrist },
    { name: 'leg', pair: true, at: leg.at, open: 0.1 },
    { name: 'foot', pair: true, parent: 'leg', at: leg.ankle },
    ...tail.slice(0, -1).map(([x, y, z], i) => ({ name: `tail${i}`, parent: i ? `tail${i - 1}` : undefined, at: i ? [x - tail[i - 1][0], y - tail[i - 1][1], z - tail[i - 1][2]] : [x, y, z] })),
  ];
  const world = {}; // 右側だけの、作るときの向きと位置
  for (const b of list) {
    const up = b.parent ? world[b.parent] : new THREE.Matrix4();
    world[b.name] = up.clone().multiply(new THREE.Matrix4().makeRotationZ(b.open ?? 0).setPosition(...b.at));
  }
  return { list, world };
}

/* ---- 肉 ---- */

// 部位ごとの形を、骨の位置と向きに合わせて置いておく。計算は右側（x が正）だけで行い、左は写す
function place(parts, world) {
  return parts.map((p) => {
    const m = world[p.bone];
    const own = p.free ? new THREE.Matrix4() : m; // free: 座標を、骨からでなく足元から測る
    if (p.to) {
      const [a, b] = [p.at, p.to].map((q) => new THREE.Vector3(...q).applyMatrix4(own));
      return { ...p, a, d: b.clone().sub(a), len: b.distanceToSquared(a) };
    }
    const t = (p.turn ?? [0, 0, 0]).map((v) => v * D);
    const back = own.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...t)).setPosition(...p.at)).invert();
    return { ...p, back: back.elements };
  });
}
function depthOf(p, x, y, z) {
  if (p.back) {
    const e = p.back;
    return reach(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14], p.r, [0, 0, 0]);
  }
  const [px, py, pz] = [x - p.a.x, y - p.a.y, z - p.a.z];
  const t = clamp((px * p.d.x + py * p.d.y + pz * p.d.z) / p.len);
  return hypot(px - p.d.x * t, py - p.d.y * t, pz - p.d.z * t) - (p.r[0] + (p.r[1] - p.r[0]) * t);
}
const field = (parts) => (x, y, z) => {
  const s = abs(x);
  let d = 1e3;
  for (const p of parts) d = blend(d, depthOf(p, p.single ? x : s, y, z), p.k ?? 4);
  return d;
};

/* ---- 皮：曲面を網目にする ---- */

function skinOver(f, [lo, hi], CELL) {
  const n = [0, 1, 2].map((i) => ceil((hi[i] - lo[i]) / CELL) + 1);
  const [nx, ny, nz] = n;
  const id = (i, j, k) => i + nx * (j + ny * k);
  const grid = new Float32Array(nx * ny * nz);
  const B = 4; // 表面から遠いかたまりは、中を調べずに飛ばす
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const mid = f(lo[0] + (i + B / 2 - 0.5) * CELL, lo[1] + (j + B / 2 - 0.5) * CELL, lo[2] + (k + B / 2 - 0.5) * CELL);
    const far = abs(mid) > B * CELL * 1.5;
    for (let c = k; c < min(nz, k + B); c++) for (let b = j; b < min(ny, j + B); b++) for (let a = i; a < min(nx, i + B); a++) grid[id(a, b, c)] = far ? mid : f(lo[0] + a * CELL, lo[1] + b * CELL, lo[2] + c * CELL);
  }
  const at = new Map(); // 面が通る升目 → 頂点の番号
  const points = [];
  const faces = [];
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = corner.map(([a, b, c]) => grid[id(i + a, j + b, k + c)]);
    const inside = v.filter((q) => q < 0).length;
    if (!inside || inside === 8) continue;
    const m = [0, 0, 0];
    let count = 0;
    for (const [a, b] of edges) {
      if (v[a] < 0 === v[b] < 0) continue;
      const t = v[a] / (v[a] - v[b]);
      for (let q = 0; q < 3; q++) m[q] += corner[a][q] + (corner[b][q] - corner[a][q]) * t;
      count++;
    }
    at.set(id(i, j, k), points.length);
    points.push([lo[0] + (i + m[0] / count) * CELL, lo[1] + (j + m[1] / count) * CELL, lo[2] + (k + m[2] / count) * CELL]);
  }
  const step = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = id(i, j, k);
    for (let q = 0; q < 3; q++) {
      const [a, b] = [grid[o] < 0, grid[o + step[q]] < 0];
      if (a === b) continue;
      const [u, v] = [step[(q + 1) % 3], step[(q + 2) % 3]];
      const [w, x, y, z] = [o - u - v, o - v, o, o - u].map((c) => at.get(c));
      faces.push(...(a ? [w, x, y, w, y, z] : [w, y, x, w, z, y]));
    }
  }
  // 頂点を曲面の上へ寄せ、向きを求める
  const normals = points.map((p) => {
    const g = [0, 0, 0];
    for (let turn = 0; turn < 3; turn++) {
      const e = 0.2;
      for (let q = 0; q < 3; q++) { const [a, b] = [[...p], [...p]]; a[q] += e; b[q] -= e; g[q] = f(...a) - f(...b); }
      const long = hypot(...g) || 1;
      for (let q = 0; q < 3; q++) g[q] /= long;
      if (turn < 2) { const d = clamp(f(...p) / (long / (2 * e)), -CELL, CELL); for (let q = 0; q < 3; q++) p[q] -= g[q] * d; }
    }
    return g;
  });
  return { points, normals, faces };
}

/* ---- 1体ぶん ---- */

// frame: { cell: 網目の細かさ（省略可）, arm: { at, open, wrist }, leg: { at, ankle }, tail: [[x, y, z, 太さ, 色], …] }
// parts: { bone, at, r, to, turn, k: なじませる幅, hue: 色, free } の並び
const cache = new Map(); // 形は1体につき1度だけ作り、着せ替えでは色だけを塗り直す
export function carveBody(id, { frame, parts }) {
  if (cache.has(id)) return cache.get(id);
  const { list, world } = skeleton(frame);
  const tail = (frame.tail ?? []).slice(0, -1).map(([x, y, z, r, hue], i) => {
    const [a, b, c, s] = frame.tail[i + 1];
    return { bone: `tail${i}`, free: true, single: true, at: [x, y, z], to: [a, b, c], r: [r, s], k: i ? 2.5 : 3, hue, side: false };
  });
  const paired = new Set(list.filter((b) => b.pair).map((b) => b.name));
  const set = place([...parts, ...tail], world);
  const f = field(set);
  // 肉が収まる箱
  const [lo, hi] = [[1e3, 1e3, 1e3], [-1e3, -1e3, -1e3]];
  for (const p of set) {
    const r = max(...p.r) + 3;
    const ends = p.back ? [new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(p.back).invert())] : [p.a, p.a.clone().add(p.d)];
    for (const e of ends) e.toArray().forEach((v, i) => { lo[i] = min(lo[i], v - r); hi[i] = max(hi[i], v + r); });
  }
  hi[0] = max(hi[0], -lo[0]);
  lo[0] = -hi[0];
  const { points, normals, faces } = skinOver(f, [lo, hi], frame.cell ?? FINE);

  const names = list.flatMap((b) => (b.pair ? [`${b.name}R`, `${b.name}L`] : [b.name]));
  const near = points.map(([x, y, z]) => set.map((p) => depthOf(p, p.single ? x : abs(x), y, z)));
  // 骨に引かれる強さ：肉の近さで決める。左右の骨は、その側だけに効かせる
  const pulls = points.map(([x], i) => {
    const own = min(...near[i]);
    const w = {};
    set.forEach((p, q) => {
      const both = paired.has(p.bone);
      const k = clamp(1 - (near[i][q] - own) / (p.bone === 'leg' || p.bone === 'arm' ? 4.5 : 6)) ** 2 * (both ? smooth(0, 3, abs(x)) : 1) + 1e-6;
      const name = both ? `${p.bone}${x < 0 ? 'L' : 'R'}` : p.bone;
      w[name] = max(w[name] ?? 0, k);
    });
    const best = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = best.reduce((s, e) => s + e[1], 0);
    return best.map(([name, k]) => [names.indexOf(name), k / sum]);
  });

  // 毛並みの画像の巻き方：胴・腕・脚・しっぽを、それぞれの軸に巻く。面ごとに、一番強く引かれる部位で決める
  const region = (bone) => names[bone].replace(/\d$/, '').replace('hips', 'trunk').replace('chest', 'trunk').replace('hand', 'arm').replace('foot', 'leg');
  const spine = frame.tail?.map(([x, y, z]) => new THREE.Vector3(x, y, z)) ?? [];
  const limb = (name, sign) => {
    const m = world[name];
    const [o, down, x] = [new THREE.Vector3().setFromMatrixPosition(m), new THREE.Vector3(), new THREE.Vector3()];
    m.extractBasis(x, down, new THREE.Vector3());
    return (p) => { const v = new THREE.Vector3(p[0] * sign, p[1], p[2]).sub(o); return [atan2(v.dot(x) * sign, v.z), v.dot(down), 1]; };
  };
  const WRAP = {
    trunk: ([x, y, z]) => [atan2(x, z), y, 2],
    armR: limb('arm', 1), armL: limb('arm', -1), legR: limb('leg', 1), legL: limb('leg', -1),
    tail(p) {
      const v = new THREE.Vector3(...p);
      let [best, out] = [Infinity, null];
      let long = 0;
      for (let i = 0; i < spine.length - 1; i++) {
        const d = spine[i + 1].clone().sub(spine[i]);
        const t = clamp(v.clone().sub(spine[i]).dot(d) / d.lengthSq());
        const off = v.clone().sub(spine[i]).addScaledVector(d, -t);
        if (off.length() < best) { best = off.length(); out = [atan2(off.x, off.dot(new THREE.Vector3(0, -d.z, d.y).normalize())), -(long + t * d.length()), 1]; }
        long += d.length();
      }
      return out;
    },
  };
  const verts = [];
  const known = new Map();
  const index = [];
  const zones = []; // 三角形ごとの部位
  for (let t = 0; t < faces.length; t += 3) {
    const tri = faces.slice(t, t + 3);
    const sum = {};
    for (const v of tri) for (const [bone, k] of pulls[v]) sum[region(bone)] = (sum[region(bone)] ?? 0) + k;
    const zone = Object.entries(sum).sort((a, b) => b[1] - a[1])[0][0];
    const uv = tri.map((v) => WRAP[zone](points[v]));
    const wide = max(...uv.map((q) => q[0])) - min(...uv.map((q) => q[0])) > PI; // 巻きの継ぎ目をまたぐ
    tri.forEach((v, i) => {
      const [a, along, tiles] = uv[i];
      const u = ((wide && a < 0 ? a + PI * 2 : a) / (PI * 2)) * tiles;
      const key = `${v}/${zone}/${wide && a < 0}`;
      if (!known.has(key)) { known.set(key, verts.length); verts.push([v, u, along / TILE]); }
      index.push(known.get(key));
    });
    zones.push(zone);
  }
  const out = { list, names, set, points, normals, faces, near, pulls, verts, index, zones, world };
  cache.set(id, out);
  return out;
}

// 色を塗って、骨の付いた皮にする
// paint: [色, 半径, 中心, ぼかし, 濃さ] を順に重ねる（左右対称） / shade(x, y, z): 陰
export function dressBody(made, color, paint = [], shade = () => 1) {
  const { set, points, normals, near, pulls, verts, index } = made;
  const ground = dye(color);
  const hues = set.map((p) => (p.hue ? dye(p.hue) : ground));
  const coats = paint.map(([hue, ...rest]) => [dye(hue), ...rest]);
  const [c, m] = [new THREE.Color(), new THREE.Color()];
  const tones = points.map(([x, y, z], i) => {
    const own = min(...near[i]);
    let sum = 0;
    c.setRGB(0, 0, 0);
    hues.forEach((h, q) => { const k = clamp(1 - (near[i][q] - own) / 1.3) ** 2; sum += k; c.add(m.copy(h).multiplyScalar(k)); });
    c.multiplyScalar(1 / sum);
    for (const [hue, r, at, soft = 0.12, full = 1] of coats) c.lerp(hue, full * (1 - smooth(1 - soft, 1 + soft, hypot((abs(x) - at[0]) / r[0], (y - at[1]) / r[1], (z - at[2]) / r[2]))));
    return c.multiplyScalar(shade(x, y, z)).toArray();
  });
  const g = new THREE.BufferGeometry();
  const put = (name, list, size) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  put('position', verts.flatMap(([v]) => points[v]), 3);
  put('normal', verts.flatMap(([v]) => normals[v]), 3);
  put('uv', verts.flatMap(([, u, w]) => [u, w]), 2);
  put('color', verts.flatMap(([v]) => tones[v]), 3);
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(verts.flatMap(([v]) => [0, 1, 2, 3].map((q) => pulls[v][q]?.[0] ?? 0)), 4));
  put('skinWeight', verts.flatMap(([v]) => [0, 1, 2, 3].map((q) => pulls[v][q]?.[1] ?? 0)), 4);
  g.setIndex(index);
  return g;
}
// 部位を選んで、その面だけの写しを作る（毛の房を植える場所）
export function region(made, geometry, keep) {
  const g = geometry.clone();
  g.setIndex(made.index.filter((_, i) => keep(made.zones[Math.floor(i / 3)])));
  return g;
}

// 骨を組む。返すのは { 名前: Bone }（左右のある骨は R と L）と、皮をかぶせる関数
export function assemble(made, parent) {
  const bones = {};
  for (const b of made.list) {
    for (const [side, k] of b.pair ? [['R', 1], ['L', -1]] : [['', 1]]) {
      const o = new THREE.Bone();
      o.position.set(b.at[0] * k, b.at[1], b.at[2]);
      o.rotation.z = (b.open ?? 0) * k;
      (b.parent ? bones[b.parent + (b.pair ? side : '')] : parent).add(o);
      bones[b.name + side] = o;
    }
  }
  parent.updateMatrixWorld(true);
  const frame = new THREE.Skeleton(made.names.map((n) => bones[n]));
  const cover = (geometry, material) => {
    const m = new THREE.SkinnedMesh(geometry, material);
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 30, 0), 90); // 姿勢のたびに測り直さない
    parent.add(m);
    m.updateMatrixWorld(true);
    m.bind(frame);
    return m;
  };
  return { bones, cover };
}
