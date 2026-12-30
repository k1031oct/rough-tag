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

// THREE.Color を直接渡すと、乳白色を混ぜない（目や口の黒い線を、灰色にしないため）
export const dye = (color) => (color.isColor ? color.clone() : new THREE.Color(tint?.[color] ?? color).lerp(MILK, milk));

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
  const c = dye(color);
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

// 毛の房：部品の表面に、短い毛の房（三角形2つ）をまばらに植える
// どの頂点も根元に置き、毛先への広がりは materials.js の tuft が、輪郭に来た房だけ描くときに付ける
// density: 表面の広さ1あたりの房の数 / comb: 毛の流れる向き / keep: 植える場所を選ぶ
export function tufts(parts, density, comb = [0, -1, 0], keep = () => true) {
  const [P, N, C, U, G, F, J, W] = [[], [], [], [], [], [], [], []];
  const [a, b, c, ab, ac] = Array.from({ length: 5 }, () => new THREE.Vector3());
  const rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5; return v - Math.floor(v); };
  let owed = 0.5; // 三角形を順にたどり、広さがたまるごとに1房ずつ植える（ほぼ等間隔になる）
  let made = 0;
  for (const g of parts) {
    const { position, normal, color, uv, skinIndex, skinWeight } = g.attributes;
    for (let t = 0; t < g.index.count; t += 3) {
      const ids = [0, 1, 2].map((k) => g.index.getX(t + k));
      [a, b, c].forEach((v, k) => v.fromBufferAttribute(position, ids[k]));
      owed += ab.subVectors(b, a).cross(ac.subVectors(c, a)).length() * 0.5 * density;
      while (owed >= 1) {
        owed -= 1;
        const i = made++;
        let [p, q] = [rnd(i, 1), rnd(i, 2)];
        if (p + q > 1) [p, q] = [1 - p, 1 - q];
        const mix = (attr) => [attr.getX, attr.getY, attr.getZ].slice(0, attr.itemSize).map((get) => get.call(attr, ids[0]) * (1 - p - q) + get.call(attr, ids[1]) * p + get.call(attr, ids[2]) * q);
        const root = mix(position);
        if (!keep(...root)) continue;
        const n = ab.fromArray(mix(normal)).normalize().toArray();
        const grow = n.map((v, k) => v + comb[k] * 0.7 + (rnd(i, 3 + k) - 0.5) * 0.6);
        const size = 0.7 + rnd(i, 6) * 0.6;
        const [tone, coat] = [mix(color), mix(uv)];
        // [横, 伸び]。長い毛と短い毛を1本ずつ、少し開いて並べる
        for (const [x, y] of [[-0.62, 0], [0.3, 0], [-0.5, 1], [-0.2, 0], [0.62, 0], [0.72, 0.72]]) {
          P.push(...root); N.push(...n); C.push(...tone); U.push(...coat); G.push(...grow); F.push(x * size, y * size);
          if (skinIndex) for (let k = 0; k < 4; k++) { J.push(skinIndex.array[ids[0] * 4 + k]); W.push(skinWeight.array[ids[0] * 4 + k]); } // 骨の動きには、根元の皮と一緒に付いていく
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3], ['grow', G, 3], ['blade', F, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  if (J.length) {
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(J, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4));
  }
  return g;
}

// 針：玉の表面に、先細りの針を1本ずつ植える。根元は細く締まり、少し上が一番太く、先は丸くすぼまる。
// 太さ・長さ・向き・しなりを1本ごとに散らし、色は根元の暗がりから先端へ変える
// [rx, ry, rz], at: 植える玉 / n: 玉の全面に並べるとした本数 / grow(向き): 長さ（0なら植えない） / comb: 流れる向きと強さ
// colors: 胴の色（1本ごとに、このどれかになる） / tip: 先端の色。長い針だけに付き、短い針は胴の色のまま先が明るむ
// [根元からの割合, 太さ, 胴の明るさ, 先端の色の濃さ]
const QUILL = [[-0.06, 0.72, 0.26, 0], [0.18, 1, 0.55, 0], [0.5, 0.92, 0.86, 0.02], [0.76, 0.7, 1.12, 0.16], [0.83, 0.6, 1.3, 1], [0.94, 0.36, 1.35, 1], [0.985, 0.17, 1.4, 1]];
const SIDES = 7;
export function quills([rx, ry, rz], at, n, grow, { colors, tip, thick = 1.6, comb = [0, 0, 0], wild = 0.2, sag = 0.16 }) {
  const [P, N, C, U, I] = [[], [], [], [], []];
  const [d, dir, u, v, o, q, c] = [...Array.from({ length: 6 }, () => new THREE.Vector3()), new THREE.Color()];
  const [flow, down] = [new THREE.Vector3(...comb), new THREE.Vector3(0, -1, 0)];
  const [body, end] = [colors.map(dye), dye(tip)];
  const rnd = (i, k) => { const r = Math.sin(i * 127.1 + k * 311.7 + n) * 43758.5; return r - Math.floor(r); };
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n + ((rnd(i, 1) - 0.5) * 1.5) / n;
    const a = i * 2.39996 + (rnd(i, 2) - 0.5) * (2.4 / Math.sqrt(n)); // 均等な並びを少し崩し、渦の筋を見せない
    const w = Math.sqrt(Math.max(0, 1 - y * y));
    d.set(Math.cos(a) * w, y, Math.sin(a) * w);
    const long = grow(d) * (0.78 + rnd(i, 3) * 0.36);
    if (!(long > 0)) continue;
    o.set(at[0] + d.x * rx, at[1] + d.y * ry, at[2] + d.z * rz);
    dir.set(d.x / rx, d.y / ry, d.z / rz).normalize().add(flow);
    dir.x += (rnd(i, 4) - 0.5) * 2 * wild;
    dir.y += (rnd(i, 5) - 0.5) * 2 * wild;
    dir.z += (rnd(i, 6) - 0.5) * 2 * wild;
    dir.normalize();
    u.crossVectors(dir, Math.abs(dir.y) > 0.9 ? q.set(1, 0, 0) : down).normalize();
    v.crossVectors(dir, u);
    const fat = thick * (0.8 + rnd(i, 7) * 0.42) * Math.min(1, 0.6 + long / 24);
    const hang = sag * (0.4 + rnd(i, 8) * 1.2) * long;
    const [hue, light] = [body[Math.floor(rnd(i, 9) * body.length)], 0.88 + rnd(i, 10) * 0.24];
    const dipped = rnd(i, 11) < 0.72 ? 1 : 0; // 残りは短い下生えで、先を染めない
    const reach = dipped ? long : long * 0.74;
    const j = P.length / 3;
    const put = (t, r, tone, dip, nx, ny, nz) => {
      P.push(...['x', 'y', 'z'].map((k) => o[k] + dir[k] * reach * t + q[k] * r + down[k] * hang * t * t));
      N.push(nx, ny, nz);
      c.copy(hue).multiplyScalar(tone * light).lerp(end, dip * dipped);
      C.push(c.r, c.g, c.b);
      U.push(0, t);
    };
    for (const [t, r, tone, dip] of QUILL) {
      for (let k = 0; k < SIDES; k++) {
        const b = (k / SIDES) * Math.PI * 2;
        q.copy(u).multiplyScalar(Math.cos(b)).addScaledVector(v, Math.sin(b));
        const lean = t > 0.6 ? 0.22 + (t - 0.6) ** 2 * 6 : 0; // すぼまる先ほど、面が先を向く
        put(t, r * fat, tone, dip, ...o.clone().copy(q).addScaledVector(dir, lean).normalize().toArray());
      }
    }
    q.set(0, 0, 0);
    put(1, 0, 1.4, 1, dir.x, dir.y, dir.z);
    for (let r = 0; r < QUILL.length - 1; r++) {
      for (let k = 0; k < SIDES; k++) {
        const [e, f, g, h] = [[r, k], [r, k + 1], [r + 1, k], [r + 1, k + 1]].map(([m, s]) => j + m * SIDES + (s % SIDES));
        I.push(e, f, g, f, h, g);
      }
    }
    const last = j + (QUILL.length - 1) * SIDES;
    for (let k = 0; k < SIDES; k++) I.push(last + k, last + ((k + 1) % SIDES), last + SIDES);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  g.setIndex(I);
  return g;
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
