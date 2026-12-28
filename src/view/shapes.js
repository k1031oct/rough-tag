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

// at: 位置, rot: 角度（度）, scale: 拡大
export function part(geometry, color, at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const g = geometry;
  scaleUv(g, scale);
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
export const pill = (color, r, len, at, rot, scale) => part(new THREE.CapsuleGeometry(r, len, 6, 14), color, at, rot, scale);
export const cone = (color, r, h, at, rot, scale, seg = 14) => part(new THREE.ConeGeometry(r, h, seg), color, at, rot, scale);
export const tube = (color, r0, r1, h, at, rot, scale, seg = 18) => part(new THREE.CylinderGeometry(r0, r1, h, seg), color, at, rot, scale);
export const ring = (color, r, t, at, rot, scale, arc = Math.PI * 2) => part(new THREE.TorusGeometry(r, t, 8, 28, arc), color, at, rot, scale);
export const box = (color, [w, h, d], at, rot, round = 0) => part(round ? new RoundedBoxGeometry(w, h, d, 3, round) : new THREE.BoxGeometry(w, h, d), color, at, rot);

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
