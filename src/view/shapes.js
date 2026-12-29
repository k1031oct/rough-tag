// 基本形状を色つきの部品として並べ、1つのジオメトリにまとめるための小道具。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TILE } from './textures.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const D = Math.PI / 180;

// 模様の細かさをそろえる：部品の周囲と高さに合わせて、画像を繰り返す回数を決める
function scaleUv(g, scale) {
  g.computeBoundingBox();
  const s = g.boundingBox.getSize(new THREE.Vector3());
  const around = Math.max(1, Math.round((Math.max(s.x * scale[0], s.z * scale[2]) * Math.PI) / TILE));
  const along = Math.max(0.3, (s.y * scale[1] * 1.4) / TILE);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, uv.getY(i) * along);
}

// build の間だけ、部品の色を map（元の色 → 新しい色）で置き換える。スキンの色違いに使う
let tint = null;
let milk = 0; // 色に混ぜる乳白色の割合。キャラ全体を柔らかい色味にそろえる
const MILK = new THREE.Color('#fff1e6');
export function tinted(map, build, soft = 0) {
  tint = map;
  milk = soft;
  try {
    return build();
  } finally {
    tint = null;
    milk = 0;
  }
}

// 箱：面ごとに、真正面から模様を当てる（薄い板でも模様が伸びない）
function planarUv(g) {
  const { position: p, normal: n, uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) {
    const [x, y, z] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    if (y >= x && y >= z) uv.setXY(i, p.getX(i) / TILE, p.getZ(i) / TILE);
    else if (x > z) uv.setXY(i, p.getZ(i) / TILE, p.getY(i) / TILE);
    else uv.setXY(i, p.getX(i) / TILE, p.getY(i) / TILE);
  }
}

// at: 位置, rot: 角度（度）, scale: 拡大
export function part(geometry, color, at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], flat = false) {
  const g = geometry;
  if (flat) planarUv(g);
  else scaleUv(g, scale);
  if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
  g.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(...at),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0] * D, rot[1] * D, rot[2] * D)),
    new THREE.Vector3(...scale),
  ));
  const c = new THREE.Color(tint?.[color] ?? color).lerp(MILK, milk);
  const n = g.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

export const ball = (color, [rx, ry, rz], at, rot, seg = 22) => part(new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)), color, at, rot, [rx, ry, rz]);
export const dome = (color, r, at, rot, scale) => part(new THREE.SphereGeometry(r, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), color, at, rot, scale);
export const pill = (color, r, len, at, rot, scale, seg = [6, 14]) => part(new THREE.CapsuleGeometry(r, len, ...seg), color, at, rot, scale);
export const cone = (color, r, h, at, rot, scale, seg = 14) => part(new THREE.ConeGeometry(r, h, seg), color, at, rot, scale);
export const tube = (color, r0, r1, h, at, rot, scale, seg = 18) => part(new THREE.CylinderGeometry(r0, r1, h, seg), color, at, rot, scale);
export const ring = (color, r, t, at, rot, scale, arc = Math.PI * 2) => part(new THREE.TorusGeometry(r, t, 8, 28, arc), color, at, rot, scale);
export const box = (color, [w, h, d], at, rot, round = 0) => part(round ? new RoundedBoxGeometry(w, h, d, 3, round) : new THREE.BoxGeometry(w, h, d), color, at, rot, undefined, true);

// 頂点の色を、その場の高さなどに合わせて暗くする。くぼみや重なりの陰を、あらかじめ塗っておくために使う
export function shade(g, dark) {
  const { position: p, color: c } = g.attributes;
  for (let i = 0; i < p.count; i++) {
    const k = dark(p.getX(i), p.getY(i), p.getZ(i));
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  }
  return g;
}

// 葉のかたまり：玉の表面に、小さな葉を1枚ずつ（三角形2つ）植える。輪郭がぎざぎざになり、木や茂みらしく見える
// n: 枚数, size: 葉の長さ, keep: 植える向きを選ぶ
export function leafy(color, [rx, ry, rz], at, n = 90, size = 7, seg = 12) {
  const [P, N, C, U, I] = [[], [], [], [], []];
  const base = new THREE.Color(color);
  const [d, nn, side, tip, o, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Color()];
  const rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7 + at[0] * 3.1 + at[2] * 1.7) * 43758.5; return v - Math.floor(v); };
  for (let i = 0; i < n; i++) {
    const y = 1 - (1.72 * (i + 0.5)) / n; // 真下には植えない
    const a = i * 2.39996 + rnd(i, 1) * 0.6;
    const q = Math.sqrt(Math.max(0, 1 - y * y));
    d.set(Math.cos(a) * q, y, Math.sin(a) * q);
    nn.set(d.x / rx, d.y / ry, d.z / rz).normalize();
    side.set(rnd(i, 2) - 0.5, rnd(i, 3) - 0.5, rnd(i, 4) - 0.5).cross(nn).normalize();
    tip.crossVectors(nn, side).multiplyScalar(0.86).addScaledVector(nn, 0.5);
    const l = size * (0.75 + rnd(i, 5) * 0.6);
    o.set(at[0] + d.x * rx * 0.93, at[1] + d.y * ry * 0.93, at[2] + d.z * rz * 0.93);
    c.copy(base).multiplyScalar((0.8 + rnd(i, 6) * 0.42) * (0.86 + 0.2 * y));
    const j = P.length / 3;
    for (const [along, out, tone] of [[0, 0, 0.72], [0.5, 0.36, 1], [0.5, -0.36, 1], [1, 0, 1.16]]) {
      P.push(o.x + tip.x * l * along + side.x * l * out, o.y + tip.y * l * along + side.y * l * out, o.z + tip.z * l * along + side.z * l * out);
      N.push(nn.x, nn.y, nn.z);
      C.push(c.r * tone, c.g * tone, c.b * tone);
      U.push(out + rnd(i, 7), along + rnd(i, 8));
    }
    I.push(j, j + 1, j + 3, j, j + 3, j + 2);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, size2] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size2));
  g.setIndex(I);
  return [shade(ball(color, [rx * 0.96, ry * 0.96, rz * 0.96], at, undefined, seg), () => 0.72), g];
}

export function starGeometry(r, depth = r * 0.5) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 + Math.PI / 2;
    const q = i % 2 ? r * 0.48 : r;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: r * 0.12, bevelThickness: r * 0.12, bevelSegments: 2 });
  g.center();
  return g;
}

export const merge = (parts) => mergeGeometries(parts);
