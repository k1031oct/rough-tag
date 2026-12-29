// 顔の造形の道具。頭は、いくつもの玉を粘土のようになだらかにつないだ1枚の曲面として彫る。
// 目・まぶた・眉・口は、その曲面に沿わせた立体の部品として作る（組み合わせは faces.js）。
import * as THREE from 'three';
import { TILE } from './textures.js';
import { dye } from './shapes.js';

const { sin, cos, abs, min, max, sqrt, hypot, PI, sign } = Math;
const clamp = (v, a, b) => min(b, max(a, v));
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

export const SKULL = [18, 16.4, 16.4];

/* ---- 頭の曲面 ---- */

// 玉の表面までの、おおよその距離
function reach(x, y, z, [rx, ry, rz], [cx, cy, cz]) {
  const [a, b, c] = [(x - cx) / rx, (y - cy) / ry, (z - cz) / rz];
  const far = hypot(a, b, c);
  return far < 1e-6 ? -min(rx, ry, rz) : (far * (far - 1)) / hypot(a / rx, b / ry, c / rz);
}
const blend = (a, b, k) => { const h = max(0, k - abs(a - b)) / k; return min(a, b) - h * h * k * 0.25; };

// lumps: 盛り上げる玉, dents: へこませる玉。どちらも [半径, 中心, なじませる幅]。左右対称で、右側（x が正）だけを書く
export function clay({ lumps = [], dents = [] }) {
  const depth = (x, y, z) => {
    const s = abs(x);
    let d = reach(s, y, z, SKULL, [0, 0, 0]);
    for (const [r, at, k = 3] of lumps) d = blend(d, reach(s, y, z, r, at), k);
    for (const [r, at, k = 2] of dents) d = -blend(-d, reach(s, y, z, r, at), k);
    return d;
  };
  const normal = (p) => {
    const e = 0.12;
    const { x, y, z } = p;
    return new THREE.Vector3(depth(x + e, y, z) - depth(x - e, y, z), depth(x, y + e, z) - depth(x, y - e, z), depth(x, y, z + e) - depth(x, y, z - e)).normalize();
  };
  // org から dir の向きへ出て、いちばん外側の面
  const cast = (org, dir) => {
    let r = 46;
    for (let i = 0; i < 70; i++) {
      const d = depth(org.x + dir.x * r, org.y + dir.y * r, org.z + dir.z * r);
      if (d < 0.004) break;
      r -= d * 0.92;
    }
    return new THREE.Vector3().copy(org).addScaledVector(dir, r);
  };
  // 面に沿う座標：org を中心に、正面から横へ x、上へ y（単位は長さ。半径 size の玉とみなす）
  const wrap = (org, size) => {
    const from = new THREE.Vector3(...org);
    const known = new Map(); // 同じ点は、着せ替えのたびに求め直さない
    return (x, y, lift = 0) => {
      const key = `${x},${y},${lift}`;
      if (!known.has(key)) known.set(key, find(from, size, x, y, lift));
      return known.get(key).clone();
    };
  };
  const find = (from, size, x, y, lift) => {
    const [a, b] = [x / size, y / size];
    const p = cast(from, new THREE.Vector3(sin(a) * cos(b), sin(b), cos(a) * cos(b)));
    return lift ? p.addScaledVector(normal(p), lift) : p;
  };
  return { cast, normal, wrap, face: wrap([0, 0, 0], 16) };
}

// 頭の曲面を網目にする。三角形は顔の側に集め、後ろ頭は粗くする
// paint: 塗り分け [色, 半径, 中心, ぼかし, 濃さ]。順に重ねる / dark: 陰 [半径, 中心, 暗さ]
export function headGeometry(shape, color, paint = [], dark = [], [nu, nv] = [52, 38]) {
  const [P, N, C, U, I] = [[], [], [], [], []];
  const [zero, dir, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Color()];
  const ground = dye(color);
  const coats = paint.map(([hue, ...rest]) => [dye(hue), ...rest]);
  const near = ({ x, y, z }, r, at) => hypot((abs(x) - at[0]) / r[0], (y - at[1]) / r[1], (z - at[2]) / r[2]);
  const [around, along] = [Math.round((SKULL[0] * 2 * PI) / TILE), (SKULL[1] * 2.8) / TILE];
  const spots = (shape.spots ??= []); // 面の位置と向き。形が同じなら使い回す
  const mid = 1.74; // いちばん細かくする高さ（鼻先のあたり）
  for (let j = 0; j <= nv; j++) {
    const s = (j / nv) * 2 - 1;
    const v = mid + s * (0.5 + 0.5 * s * s) * (s < 0 ? mid : PI - mid);
    for (let i = 0; i <= nu; i++) {
      const w = (i / nu) * 2 - 1;
      const u = w * (0.45 + 0.55 * w * w) * PI;
      dir.set(sin(u) * sin(v), cos(v), cos(u) * sin(v));
      const at = j * (nu + 1) + i;
      if (!spots[at]) { const q = shape.cast(zero, dir); spots[at] = [q, shape.normal(q)]; }
      const [p, n] = spots[at];
      P.push(p.x, p.y, p.z);
      N.push(n.x, n.y, n.z);
      U.push((u / PI / 2 + 0.5) * around, (1 - v / PI) * along);
      c.copy(ground);
      for (const [hue, r, at, soft = 0.12, full = 1] of coats) c.lerp(hue, full * (1 - smooth(1 - soft, 1 + soft, near(p, r, at))));
      let k = 1;
      for (const [r, at, deep] of dark) k *= 1 - deep * (1 - smooth(0.4, 1.1, near(p, r, at)));
      C.push(c.r * k, c.g * k, c.b * k);
      if (i < nu && j < nv) {
        const a = j * (nu + 1) + i;
        if (j) I.push(a, a + nu + 1, a + 1);
        if (j < nv - 1) I.push(a + 1, a + nu + 1, a + nu + 2);
      }
    }
  }
  return geometry(P, N, C, U, I);
}

function geometry(P, N, C, U, I) {
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  g.setIndex(I);
  return g;
}

/* ---- 曲面に沿わせる部品 ---- */

// 網目の面。at(u, v) が位置を、tone(u, v) が明るさか色を返す。u は右へ、v は上へ進むと表が手前を向く
export function sheet(color, nu, nv, at, tone = null) {
  const [P, C, U, I] = [[], [], [], []];
  const hue = dye(color);
  const c = new THREE.Color();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const p = at(i / nu, j / nv);
    P.push(p.x, p.y, p.z);
    U.push(p.x / TILE, p.y / TILE);
    const t = tone?.(i / nu, j / nv) ?? 1;
    if (t.isColor) c.copy(t); else c.copy(hue).multiplyScalar(t);
    C.push(c.r, c.g, c.b);
    if (i < nu && j < nv) {
      const a = j * (nu + 1) + i;
      I.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1);
    }
  }
  const g = geometry(P, P.map(() => 0), C, U, I);
  g.computeVertexNormals();
  return g;
}

// 太さの変わり方（0→1 の位置に対する倍率）
export const ROUND = (t) => sqrt(max(0, 1 - (2 * t - 1) ** 6)); // 両端が丸い
export const BRUSH = (t) => sin(PI * t) ** 0.6; // 筆の跡のように、両端が細い
export const POINT = (t) => max(0, 1 - t) ** 0.72 * min(1, 0.72 + t * 1.4); // 先がとがる
export const PLUME = (t) => (0.5 + 1.1 * t) * sqrt(max(0, 1 - t ** 2.6)); // 羽。先の手前がいちばん広い

// 点をなめらかにつなぐ、太さの変わる線。flat: 厚みの割合 / out: 厚みの向き（省略すると頭の中心から外へ）
export function sweep(color, points, width, { n = 10, sides = 6, flat = 1, shape = ROUND, out = null, tip = null } = {}) {
  const line = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p))));
  const [P, C, U, I, N] = [[], [], [], [], []];
  const [side, up, d, m] = Array.from({ length: 4 }, () => new THREE.Vector3());
  const [hue, end, c] = [dye(color), tip && dye(tip), new THREE.Color()];
  const long = line.getLength();
  for (let j = 0; j <= n; j++) {
    const t = shape === POINT || shape === PLUME ? j / n : 0.5 - cos((PI * j) / n) / 2; // 丸い端は細かく刻む
    const p = line.getPoint(t);
    line.getTangent(t, d);
    side.crossVectors(d, up.copy(out ?? p)).normalize();
    up.crossVectors(side, d).normalize();
    const r = width * max(0.02, shape(t));
    c.copy(hue);
    if (end) c.lerp(end, smooth(0.35, 1, t));
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * PI * 2;
      m.copy(side).multiplyScalar(cos(a) * r).addScaledVector(up, sin(a) * r * flat);
      P.push(p.x + m.x, p.y + m.y, p.z + m.z);
      m.copy(side).multiplyScalar(cos(a) * flat).addScaledVector(up, sin(a)).normalize();
      if (j === 0 || j === n) m.addScaledVector(d, j ? 1.5 : -1.5).normalize();
      N.push(m.x, m.y, m.z);
      C.push(c.r, c.g, c.b);
      U.push(((i / sides) * width * 4) / TILE, (t * long) / TILE);
      if (i < sides && j < n) {
        const q = j * (sides + 1) + i;
        I.push(q, q + sides + 1, q + 1, q + 1, q + sides + 1, q + sides + 2);
      }
    }
  }
  return geometry(P, N, C, U, I);
}

// 左右を入れ替えた写し。面の向きも直す
export function mirror(g) {
  const m = g.clone();
  for (const name of ['position', 'normal']) { const a = m.attributes[name]; for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); }
  const { array: x } = m.index;
  for (let i = 0; i < x.length; i += 3) [x[i], x[i + 1]] = [x[i + 1], x[i]];
  return m;
}
export const pair = (list) => list.flatMap((g) => [g, mirror(g)]);

// 耳：根元が頭へ向けて広がり、前がくぼんだ1枚。inner: くぼみの色 / bend(t): 根元からの曲がり（ラジアン。正で外へ）
// slim: 小さいほど、幅のある所が長く続く
export function ear(color, inner, { h, w, d = w * 0.5, base = -4, cup = 1.5, flare = 0.35, slim = 0.8, bend = () => 0, n = 12, sides = 18 }) {
  const [skin, hollow] = [dye(color), dye(inner)];
  const spine = [new THREE.Vector3(0, base, 0)];
  for (let j = 1; j <= n; j++) { const a = bend((j - 0.5) / n); spine.push(spine[j - 1].clone().add(new THREE.Vector3(sin(a), cos(a), 0).multiplyScalar(h / n))); }
  const c = new THREE.Color();
  const wide = (t) => max(0.01, sin(PI * (0.2 + 0.8 * t))) ** slim * (1 + flare * (1 - t) ** 5);
  const deep = (u, t) => smooth(0.25, 0.95, sin(u)) * smooth(0.06, 0.3, t) * (1 - smooth(0.82, 1, t)); // くぼみの深さ
  const g = sheet(color, sides, n, (u, t) => {
    const a = -u * PI * 2 - PI / 2; // つなぎ目は後ろ
    const k = wide(t);
    const turn = bend(t);
    const [x, z] = [cos(a) * w * k, sin(a) * d * (0.35 + 0.65 * k) * min(1, k * 1.6) - deep(a, t) * d * cup];
    const p = spine[Math.round(t * n)];
    return new THREE.Vector3(p.x + x * cos(turn), p.y - x * sin(turn), z);
  }, (u, t) => {
    const k = deep(-u * PI * 2 - PI / 2, t);
    return c.copy(skin).lerp(hollow, smooth(0.15, 0.5, k)).multiplyScalar(1 - 0.22 * k);
  });
  g.userData.fur = g.clone().setIndex([...g.index.array].filter((_, i) => { const u = (Math.floor(i / 6) % sides) / sides; return u < 0.24 || u >= 0.74; })); // 毛の房は、くぼみの中には植えない
  return g;
}
// 毛の房を植えない部品（目や口の線）
export const bald = (list) => { for (const g of list) g.userData.fur = null; return list; };

/* ---- 目。中心が原点、+Z が手前、x は外側が正の、半径1の玉の上で考える ---- */

const ball1 = (x, y, s, r) => { // 玉の上の点。はみ出したら縁に留める
  const q = hypot(x, y);
  const k = q > 0.995 ? 0.995 / q : 1;
  return new THREE.Vector3(x * k * r[0] * s, y * k * r[1] * s, sqrt(max(0, 1 - (q * k) ** 2)) * r[2] * s);
};
// 玉の上の丸い面。hues: [中心からの割合, 色] の並び
function disc(r, [x, y], [w, h], s, hues, sides = 18) {
  const list = hues.map(([at, c]) => [at, new THREE.Color(c)]);
  const c = new THREE.Color();
  return sheet('#ffffff', sides, list.length - 1, (u, v) => {
    const q = list[Math.round((1 - v) * (list.length - 1))][0];
    return ball1(x + cos(u * PI * 2) * w * q, y + sin(u * PI * 2) * h * q, s, r);
  }, (u, v) => c.copy(list[Math.round((1 - v) * (list.length - 1))][1]));
}

const edge = ([h, slant = 0, curve = 0], x) => h + slant * x + curve * (1 - x * x);
// まぶた。line の高さまで玉を包む。side: 1 なら上まぶた、-1 なら下まぶた
function lid(color, r, line, side, s = 1.12) {
  const at = (u, v) => {
    const x = -cos(PI * u) * 0.998;
    const q = sqrt(1 - x * x);
    const cut = Math.asin(clamp(edge(line, x) / q, -1, 1));
    const from = side * 2.3;
    const k = v > 0.86 ? (v === 1 ? 0.95 : 1.03) : 1; // 縁は少し厚く盛り、内側へ折り込む
    const a = from + (cut - from) * min(1, v / 0.88);
    return new THREE.Vector3(x * r[0] * s * k, sin(a) * q * r[1] * s * k, cos(a) * q * r[2] * s * k);
  };
  return sheet(color, 14, 8, side > 0 ? (u, v) => at(1 - u, v) : at, (u, v) => 1.04 - 0.2 * v ** 3);
}
// まぶたの縁の線。flick: 目じりの先へのはね
function lash(color, r, line, width, flick = 0, s = 1.17) {
  let [a, b] = [-0.97, 0.97];
  while (a < 0 && abs(edge(line, a)) > sqrt(1 - a * a)) a += 0.03;
  while (b > 0 && abs(edge(line, b)) > sqrt(1 - b * b)) b -= 0.03;
  const list = Array.from({ length: 7 }, (_, i) => { const x = a + ((b - a) * i) / 6; return ball1(x, edge(line, x), s, r); });
  if (flick) list.push(list[6].clone().add(new THREE.Vector3(r[0] * 0.2, r[1] * flick, -r[2] * 0.12)));
  return sweep(color, list, width, { n: 12, flat: 0.7, out: new THREE.Vector3(0, 0, 1), shape: flick ? (t) => ROUND(t) * (0.62 + 0.5 * t) : BRUSH });
}

const WHITE = '#fffdf8';
export const INK = new THREE.Color('#1d1626');
const SOOT = new THREE.Color('#3b2730'); // ふだんの目の縁
// 片目ぶんの部品。rimless: ふだんの目に、白目のふちの線を付けない（眼鏡に埋まるため） / r: 半径 / skin: まぶたの色 / iris: 虹彩の色（なければ黒目だけ） / k: 右目=1、左目=-1（光はどちらも左上に入れる）
// look: { up, low: まぶたの高さ [高さ, 傾き, 丸み], shut: 閉じた目の線, gaze: 視線, pupil: 黒目の大きさ, dot: 全部が黒目, swirl: ぐるぐる,
//         glow: 瞳の下側の照り返し, spark: 映り込む光の大きさ, soft: 縁の線を細く、やわらかい色に, lashes: 閉じた目の、目じりのまつげの本数 }
export function eyeParts({ r, skin, line = INK, lash: rim = INK, iris = null, lashWidth = 0.9, rimless = false }, look, k) {
  const [coat, shiny] = [[], []];
  if (look.soft) rim = SOOT;
  if (look.shut) {
    coat.push(lid(skin, r, look.shut, 1), lid(skin, r, look.shut, -1));
    coat.push(lash(line, r, look.shut, lashWidth * 1.15));
    for (let i = 0; i < (look.lashes ?? 0); i++) {
      const x = 0.86 - i * 0.26;
      const y = edge(look.shut, x);
      coat.push(sweep(line, [ball1(x, y, 1.17, r), ball1(x, y, 1.17, r).add(new THREE.Vector3(r[0] * (0.2 - i * 0.05), -r[1] * (0.1 + i * 0.07), 0.1))], lashWidth * 0.62, { n: 4, sides: 5, flat: 0.7, out: new THREE.Vector3(0, 0, 1), shape: POINT }));
    }
    return { coat, shiny };
  }
  const [gx, gy] = look.gaze ?? [0, 0];
  const ratio = r[0] / r[1];
  const p = look.pupil ?? 0.5;
  const at = [gx, gy];
  if (look.dot) shiny.push(disc(r, [0, 0], [1, 1], 1, [[0, '#4a3350'], [0.5, INK], [0.8, INK], [1, '#120c18']], look.glow ? 32 : 18));
  if (look.dot && look.glow) shiny.push(disc(r, [0, -0.5], [0.56, 0.36], 1.015, [[0, new THREE.Color(iris).lerp(INK, 0.35)], [0.5, new THREE.Color(iris).lerp(INK, 0.65)], [1, INK]]));
  else shiny.push(disc(r, [0, 0], [1, 1], 1, [[0, WHITE], [0.5, WHITE], [0.86, '#f1e8ea'], [1, '#b9a9b4']], look.glow ? 28 : 20));
  if (look.swirl) {
    const turns = Array.from({ length: 22 }, (_, i) => { const a = i * 0.62; return ball1((cos(a) * i * 0.036 * p) / 0.5, (sin(a) * i * 0.036 * p) / 0.5, 1.03, r); });
    coat.push(sweep(INK, turns, 0.42, { n: 40, sides: 5, flat: 0.6, out: new THREE.Vector3(0, 0, 1) }));
  } else if (!look.dot) {
    if (iris) shiny.push(disc(r, at, [p, p * ratio], 1.03, [[0, iris], [0.62, iris], [0.86, new THREE.Color(iris).multiplyScalar(0.6)], [1, INK]], look.glow ? 28 : 18));
    const q = iris ? p * (look.glow ? 0.66 : 0.62) : p;
    shiny.push(disc(r, at, [q, q * ratio], look.glow ? 1.06 : 1.055, look.glow ? [[0, INK], [0.4, INK], [0.75, INK], [1, INK]] : [[0, INK], [1, INK]], look.glow ? 24 : 14));
    if (iris && look.glow) shiny.push(disc(r, [gx, gy - p * 0.58 * ratio], [p * 0.58, p * 0.33 * ratio], 1.072, [[0, new THREE.Color(iris).lerp(new THREE.Color('#fff2d0'), 0.62)], [0.35, new THREE.Color(iris).lerp(new THREE.Color('#fff2d0'), 0.46)], [0.7, new THREE.Color(iris).lerp(new THREE.Color('#fff2d0'), 0.2)], [1, iris]]));
  }
  if (!look.swirl) { // 映り込む光
    const q = look.dot ? 0.62 : p;
    const big = look.spark ?? 1;
    const s = look.dot ? 1.03 : look.glow ? 1.09 : 1.075;
    shiny.push(disc(r, [gx - k * q * (look.soft ? 0.3 : 0.42), gy + q * (look.soft ? 0.36 : 0.44)], [q * 0.36 * big, q * 0.4 * big * ratio], s, [[0, '#ffffff'], [1, '#ffffff']], look.glow ? 18 : 10));
    shiny.push(disc(r, [gx + k * q * 0.4, gy - q * 0.42], [q * 0.17 * big, q * 0.18 * big * ratio], s, [[0, '#ffffff'], [1, '#e8dcf2']], look.glow ? 12 : 8));
  }
  if (!look.dot && !(rimless && look.soft)) coat.push(sweep(rim, Array.from({ length: 13 }, (_, i) => new THREE.Vector3(cos((i * PI) / 6) * r[0] * (look.soft ? 0.985 : 1.01), sin((i * PI) / 6) * r[1] * (look.soft ? 0.985 : 1.01), r[2] * (look.soft ? 0.22 : 0.1))), look.soft ? 0.32 : 0.42, { n: 26, sides: 5, out: new THREE.Vector3(0, 0, 1), shape: () => 1 })); // 白目のふち
  if (look.up) coat.push(lid(skin, r, look.up, 1), lash(rim, r, look.up, lashWidth * (look.heavy ?? 1), look.flick ?? 0));
  if (look.low) coat.push(lid(skin, r, look.low, -1));
  return { coat, shiny };
}

/* ---- 口。P(x, y, 浮き) は鼻先の曲面に沿う座標 ---- */

export const stroke = (P, color, points, width, shape = ROUND) => sweep(color, points.map(([x, y]) => P(x, y, 0.12)), width, { n: points.length * 3, sides: 6, flat: 0.8, shape });

// ひらいた口。線は体表と同じつやのない材質（coat）、歯と舌はつやのある材質（shiny）にする。
// from, to: 両端 / top, low: 上下の線のふくらみ / lean: いちばん深い所の寄り（0.5 が中央）
// teeth: 上の歯の本数 / bite: 歯が口をふさぐ割合 / fangs: [位置, 長さ] の牙 / tongue: 舌を出すか
export function openMouth(P, { from, to, top = 0.4, low = 3, lean = 0.5, teeth = 0, bite = 0.45, fangs = [], tongue = false, lip = 0.42 }) {
  const bow = (t) => { const s = t < lean ? (t / lean) * 0.5 : 0.5 + ((t - lean) / (1 - lean)) * 0.5; return sin(PI * s) ** 0.85; };
  const row = (t, v) => { // v: 0 が下の線、1 が上の線
    const [x, y] = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
    return [x, y - bow(t) * (low + (top - low) * v)];
  };
  const at = (t, v, lift) => P(...row(t, v), lift);
  const coat = [];
  const out = [sheet('#7c2036', 14, 4, (u, v) => at(u, v, 0.14), (u, v) => 1 - 0.62 * v)];
  const loop = [...Array.from({ length: 9 }, (_, i) => at(i / 8, 1, 0.45)), ...Array.from({ length: 7 }, (_, i) => at(1 - (i + 1) / 8, 0, 0.45)), at(0, 1, 0.45)];
  coat.push(sweep(INK, loop, lip, { n: 32, sides: 5, flat: 0.9, shape: () => 1 }));
  if (tongue) out.push(sheet('#f58a9c', 8, 4, (u, v) => at(0.24 + u * 0.52, 0.04 + v * 0.42 * sin(PI * (0.12 + 0.76 * u)), 0.2 + 0.75 * sin(PI * u) * sin(PI * v)), (u, v) => 0.8 + 0.25 * sin(PI * v)));
  for (let i = 0; i < teeth; i++) {
    const [a, b] = [0.08 + (i / teeth) * 0.84 + 0.006, 0.08 + ((i + 1) / teeth) * 0.84 - 0.006];
    out.push(sheet('#fffdf4', 3, 3, (u, v) => at(a + (b - a) * u, 1 - bite * (1 - v), 0.22 + 0.3 * (sin(PI * u) * sin(PI * v)) ** 0.5), (u, v) => 0.9 + 0.1 * v));
  }
  for (const [t, long] of fangs) {
    const [x, y] = row(t, long < 0 ? 0.04 : 0.96);
    out.push(sweep('#fffdf4', [P(x, y, 0.2), P(x, y - long * 0.55, 0.7), P(x, y - long, 0.55)], 0.72, { n: 5, sides: 6, flat: 0.8, shape: POINT }));
  }
  return { coat, shiny: out };
}
