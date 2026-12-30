// 8体とホー先生の顔。どれも幼い顔つきで、広いおでこの下に、目・鼻・口が低く集まる。頭の形・塗り分け・鼻や歯などの動かない部品と、表情ごとの目・眉・口を決める。
// 道具は sculpt.js。座標は頭の中心が原点、正面が +Z。左右対称の物は、右側（x が正）だけを書く。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ball, part } from './shapes.js';
import { BRUSH, INK, PLUME, POINT, bald, clay, eyeParts, headGeometry, mirror, openMouth, pair, sheet, stroke, sweep } from './sculpt.js';
import { MOODS } from './textures.js';

const BLUSH = '#ff8f98';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// 鼻：上が広く下がすぼまる丸い三角。穴も付ける
function nose(color, [x, y, z], [w, h, d], { taper = 0.24, tilt = 0, hole = 0.2 } = {}) {
  const g = ball(color, [w, h, d], [0, 0, 0], undefined, 18);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 + (taper * p.getY(i)) / h));
  g.computeVertexNormals();
  const holes = hole ? pair([ball(new THREE.Color('#1a0d14'), [w * hole, h * hole * 0.9, d * 0.16], [w * 0.4, -h * 0.34, d * 0.84], [16, 24, 24], 8)]) : [];
  for (const o of [g, ...holes]) o.rotateX(-tilt).translate(x, y, z);
  return { shiny: [g], line: holes };
}
// 前歯：丸い板。P の面に立てる
const incisor = (P, x, y, [w, h], lift = 0.5) => { const p = P(x, y, lift); return part(new RoundedBoxGeometry(w, h, 1.5, 2, 0.7), '#fffdf4', [p.x, p.y, p.z], [6, 0, x * -1.2]); };
// 口の部品をまとめる。線は体表と同じ材質（coat）、歯と舌はつやのある材質（shiny）
const mouthOf = (open, shiny = []) => ({ coat: open.coat, shiny: [...open.shiny, ...shiny] });
const lines = (...coat) => ({ coat, shiny: [] });
// 羽や毛の束。根元から先へ点を並べる
const plume = (color, points, width, tip = null, flat = 0.34) => sweep(color, points, width, { n: 7, sides: 6, flat, shape: PLUME, tip });
const tuft = (color, points, width, tip = null) => sweep(color, points, width, { n: 6, sides: 6, flat: 0.55, shape: POINT, tip });

// 眉の形（目の中心からの [横, 高さ]。目頭 → 目じり）
// 目はどの表情でも同じ黒い玉なので、悪い顔は、玉の上にかぶさる太い眉と、口・歯で作る
const BROW = {
  low: [[-4.8, 1.5], [-0.4, 4.2], [5.4, 8]], // 目頭が下がる：悪い顔
  worry: [[-3.4, 8.2], [0.2, 7.6], [4.2, 5]], // 目頭が上がる：怯え
  up: [[-2.8, 7], [0.4, 8.1], [3.6, 6.8]],
  soft: [[-1.7, 7.3], [0.2, 7.8], [2.2, 6.9]], // 短く、目頭がわずかに上がる：ふだんのやわらかい眉
};
const lift = (list, dy, turn = 0) => list.map(([x, y]) => [x, y + dy + x * turn]);
const SMILE = [-0.3, 0, 0.95]; // 笑って閉じた、上がった線

const NORMAL_W = (P, s = 1, y = 0) => [[[0, y], [1.1 * s, y - 1.05 * s], [2.3 * s, y - 1.1 * s], [3.5 * s, y - 0.1]], [[0, y], [-1.1 * s, y - 1.05 * s], [-2.3 * s, y - 1.1 * s], [-3.5 * s, y - 0.1]]].map((l) => stroke(P, INK, l, 0.46));
// ほっぺ：低い所で、ぷっくりふくらむ
const cheek = (x = 10.8, r = 6.8) => [[r, r * 0.84, 7], [x, -8.4, 7.2], 5];
const blush = (full = 0.6) => [BLUSH, [3.9, 2.6, 7], [12.8, -7.6, 11], 0.6, full];

// 1体ぶんの指定。c は characters.js の色
// shape: 頭の凹凸 / paint, dark: 塗り分けと陰（headGeometry） / eyes: 目の位置と大きさ / snout: 口の座標の [中心, 半径]
// parts(S, P): いつも出ている部品。S は顔全体、P は鼻先の面 / moods: 表情ごとの [目, 眉, 口]
const FACES = {
  // 負けず嫌いのウサギ：縦長の目、ふっくらした鼻先、2本の前歯
  pyoko: (c) => ({
    shape: { lumps: [[[4.6, 3.7, 4.8], [2.9, -7.8, 12.4], 2.6], [[3.6, 2.6, 3.6], [0, -11, 11], 2.4], cheek()] },
    paint: [[c.snout, [8.2, 5.6, 9], [0, -8.2, 13.4], 0.2], blush()],
    snout: [[0, -8.2, 6.4], 10],
    eyes: { at: [9, -3.6], r: [3.2, 4, 2.9], yaw: 20, skin: c.body },
    brow: '#b98f98',
    parts: (S, P) => ({ line: [stroke(P, '#a8566a', [[0, 2.2], [0, 1.2], [0, 0.2]], 0.26)], nose: nose('#ef8aa0', P(0, 3.6, 0.1).toArray(), [2.2, 1.5, 1.5], { taper: 0.4 }), shiny: [] }),
    moods: {
      normal: [{}, BROW.soft, (P) => mouthOf(openMouth(P, { from: [-1.7, 0.1], to: [1.7, 0.1], top: 0.2, low: 2.5, tongue: true, lip: 0.28 }), [-0.68, 0.68].map((x) => incisor(P, x, -0.7, [1.3, 1.4], 0.3)))],
      // 片側へ思い切り引いた口から、前歯をむく
      foul: [{}, BROW.low, (P) => mouthOf(openMouth(P, { from: [-5.6, 0], to: [6.6, 1.8], top: 1, low: 4.6, lean: 0.55, tongue: true }), [-0.5, 1.4].map((x) => incisor(P, x, -1.5, [1.9, 2.3], 0.45)))],
      happy: [{ shut: SMILE }, null, (P) => mouthOf(openMouth(P, { from: [-4, 0.6], to: [4, 0.6], top: 0.7, low: 4.6, tongue: true }), [-0.92, 0.92].map((x) => incisor(P, x, -0.8, [1.75, 1.9], 0.4)))],
    },
  }),
  // 無実の顔のモグラ：小さなつぶらな目、大きな桃色の鼻、突き出た前歯
  dogu: (c) => ({
    shape: { lumps: [[[5.2, 4.2, 6], [3.3, -7.4, 12.6], 3], [[4.6, 3.6, 5.6], [0, -4.6, 14.8], 3], [[4, 2.6, 3.6], [0, -11.2, 11.4], 2.4], cheek()] },
    paint: [[c.snout, [9.6, 6.4, 12], [0, -7.4, 14.4], 0.22], ['#f0b89a', [4.4, 3.4, 6], [0, -4.2, 19.6], 0.4, 0.7], blush(0.5)],
    snout: [[0, -7.6, 6.6], 11.2],
    eyes: { at: [9.6, -2.6], r: [2.4, 2.5, 2.2], yaw: 24, skin: c.body },
    brow: '#4a2a1c',
    parts: (S, P) => ({ nose: nose('#f2a48f', P(0, 3.8, 0.4).toArray(), [4, 3, 3], { taper: 0.08, hole: 0.17 }), shiny: [...[-1.15, 1.15].map((x) => incisor(P, x, -2.9, [2.15, 2.7], 0.9))] }),
    moods: {
      normal: [{}, lift(BROW.soft, -1.6), (P) => lines(stroke(P, INK, [[-3, -0.7], [-2.1, -1.4], [-1, -1.6], [0, -1.4], [1, -1.6], [2.1, -1.4], [3, -0.7]], 0.44))],
      // 静かに、歯だけをずらりと見せる
      foul: [{}, lift(BROW.low, -0.8, -0.14), (P) => openMouth(P, { from: [-6.8, 0.6], to: [7.2, 1.3], top: 1.5, low: 5, teeth: 9, bite: 0.86 })],
      happy: [{ shut: SMILE }, null, (P) => openMouth(P, { from: [-4.4, -0.2], to: [4.4, -0.2], top: 1, low: 4.8, tongue: true })],
    },
  }),
  // 人を食ったタヌキ：たれた目もとの模様、頬の毛、とぼけた眉
  tanukeru: (c) => ({
    shape: { lumps: [[[4.6, 3.6, 5], [3, -8, 12.4], 2.6], [[3.6, 3, 5], [0, -5.6, 13.6], 3], [[3.8, 2.6, 3.6], [0, -11.2, 10.8], 2.4], cheek(11.2, 7)] },
    paint: [
      [c.paw, [6, 5.6, 9], [8.6, -2.8, 14], 0.16, 0.86], [c.paw, [4.8, 3.8, 9], [12.8, -5.8, 11], 0.18, 0.86], [c.belly, [3.8, 2, 8], [6.8, 5.2, 14], 0.3],
      [c.snout, [8, 5.2, 9], [0, -8.6, 13.4], 0.16], [c.snout, [2.8, 4.6, 9], [0, -4.6, 14.4], 0.3], blush(0.46),
    ],
    snout: [[0, -8.2, 6.4], 10],
    eyes: { at: [9, -3.2], r: [3.2, 3.4, 2.8], yaw: 21, skin: c.paw },
    brow: INK,
    parts: (S, P) => ({
      line: [stroke(P, INK, [[0, 2.2], [0, 1.1], [0, 0]], 0.28)],
      nose: nose(INK, P(0, 3.9, 0.2).toArray(), [2.6, 1.9, 1.8], { taper: 0.34 }), shiny: [],
      coat: pair([[13.6, -4.8, 21.4, -7.2], [13.2, -8.2, 20, -11.8], [11.6, -10.8, 16.4, -15]].map(([x, y, a, b]) => tuft(c.body, [V(x - 1, y, 6), V((x + a) / 2 + 0.8, (y + b) / 2 + 0.7, 3.6), V(a, b, -2.4)], 4.6))),
    }),
    moods: {
      normal: [{}, BROW.soft, (P) => lines(...NORMAL_W(P, 0.78))],
      // 片方の眉をつり上げ、片側だけで笑う
      foul: [{}, (k) => lift(BROW.low, k > 0 ? 2.4 : -0.3, k > 0 ? 0.04 : -0.12), (P) => openMouth(P, { from: [-5, -0.2], to: [6.6, 3], top: 2.1, low: 5.2, lean: 0.58, teeth: 7, bite: 0.88, fangs: [[0.24, 2.2]] })],
      happy: [{ shut: SMILE }, null, (P) => openMouth(P, { from: [-4.2, 0.4], to: [4.2, 0.4], top: 0.8, low: 4.5, tongue: true, fangs: [[0.16, 1.4], [0.84, 1.4]] })],
    },
  }),
  // けんか腰のハリネズミ：とがって上を向いた鼻先、太い眉、口の端の牙
  hariki: (c) => ({
    shape: { lumps: [[[4.8, 4.1, 6.4], [0, -6.2, 13.4], 4.4], [[3.1, 2.7, 4.6], [0, -5.2, 17.4], 3.4], [[3.8, 2.8, 4.2], [2.6, -8.6, 12.4], 2.4], [[3.8, 2.6, 3.6], [0, -11, 11], 2.4], cheek(10.6)] },
    paint: [[c.snout, [7.4, 5.6, 12], [0, -7.2, 15.4], 0.24], blush()],
    snout: [[0, -7.6, 6.4], 11],
    eyes: { at: [9, -3.2], r: [3, 3.3, 2.8], yaw: 21, skin: c.body },
    brow: c.brow, browWidth: 1.3,
    parts: (S, P) => ({
      line: [stroke(P, INK, [[0, 1.5], [0, 0.6], [0, -0.4]], 0.26)],
      nose: nose(INK, [0, -4.3, 22], [2.9, 2.4, 2.4], { taper: 0.16, tilt: 0.16 }), shiny: [...plaster(S)],
    }),
    moods: {
      // 強がりは、太くて短い眉と、口の端からのぞく八重歯だけに残す
      normal: [{}, [[-2.2, 6.6], [0.2, 7.3], [2.5, 6.4]], (P) => ({ coat: NORMAL_W(P, 0.78, -0.4), shiny: [sweep('#fffdf4', [P(1.7, -1.1, 0.2), P(1.75, -2, 0.7), P(1.8, -2.9, 0.4)], 0.85, { n: 5, shape: POINT })] })],
      // 隠す気のない怒り顔。歯をむき出しにして食いしばる
      foul: [{}, lift(BROW.low, -0.6, 0.1), (P) => openMouth(P, { from: [-7.2, 0.9], to: [8, 2], top: 1.3, low: 5.6, teeth: 8, bite: 0.9, fangs: [[0.18, 2.6], [0.82, 2.6]] })],
      happy: [{ shut: SMILE }, BROW.up, (P) => openMouth(P, { from: [-4.6, 0.2], to: [4.6, 0.2], top: 1, low: 4.8, tongue: true, fangs: [[0.18, 1.5], [0.82, 1.5]] })],
    },
  }),
  // のんきなスカンク：細い鼻筋に白い線、横に広い目と、長いまつげ
  puko: (c) => ({
    shape: { lumps: [[[3.9, 3.2, 5], [2.5, -7.8, 12.8], 2.4], [[3.1, 3.2, 5.2], [0, -5, 13.6], 3.4], [[3.4, 2.6, 3.6], [0, -10.8, 11], 2.4], cheek()] },
    paint: [['#ffffff', [2.7, 16.5, 30], [0, 14, -4], 0.14], [c.belly, [5, 5, 9], [9.2, -3.6, 14], 0.4, 0.75], [c.snout, [6.6, 4.8, 9], [0, -8, 13.8], 0.18], ['#ffffff', [1.7, 7, 9], [0, -0.6, 15], 0.3], blush(0.38)],
    snout: [[0, -7.9, 6.4], 10],
    eyes: { at: [9.2, -3.4], r: [3.4, 3.1, 2.7], yaw: 21, skin: c.belly, line: '#ffffff' },
    brow: '#ffffff',
    parts: (S, P) => ({ line: [stroke(P, INK, [[0, 2.2], [0, 1.1], [0, 0]], 0.26)], nose: nose(INK, P(0, 3.7, 0.2).toArray(), [2.2, 1.6, 1.6], { taper: 0.34 }), shiny: [], coat: pair([[13.6, -5.2, 20.2, -8], [12.6, -8.6, 17.8, -13]].map(([x, y, a, b]) => tuft(c.body, [V(x - 1, y, 6), V((x + a) / 2 + 0.8, (y + b) / 2 + 0.6, 3.6), V(a, b, -2)], 4.2))) }),
    moods: {
      normal: [{ lashes: 2 }, lift(BROW.soft, -0.4, -0.12), (P) => lines(...NORMAL_W(P, 0.76))],
      // 口の両端を高く上げる。悪いと思っていない顔
      foul: [{ lashes: 2 }, lift(BROW.low, 0.6, -0.16), (P) => openMouth(P, { from: [-6, 2.2], to: [6.6, 3], top: 3.4, low: 6.2, teeth: 7, bite: 0.8, fangs: [[0.2, 1.9]] })],
      happy: [{ shut: SMILE }, null, (P) => openMouth(P, { from: [-3.8, 0.5], to: [3.8, 0.5], top: 0.7, low: 4.4, tongue: true })],
      scared: [{ lashes: 2, spark: 1.5, size: 0.9 }, null, null],
    },
  }),
  // 皮肉屋のカラス：先の曲がった短いくちばし、頬の羽
  kuroe: (c) => ({
    shape: { lumps: [[[5.2, 4.4, 4.8], [0, -5.4, 12.4], 4], cheek(10.4, 6.4), [[4, 3.4, 5], [0, 14.4, -2], 5]] },
    paint: [[c.belly, [6.4, 6.2, 8], [9, -3.6, 14], 0.3, 0.95], blush(0.3)],
    beak: { at: [0, -5.4, 12.6], long: 10, wide: 4.6, tall: 3.8, hook: 2.4, color: '#ffc431', under: '#e39a1b' },
    eyes: { at: [9.2, -3], r: [3.1, 3.5, 2.8], yaw: 21, skin: c.belly, line: '#ffffff' },
    brow: '#ffffff',
    parts: (S) => ({
      coat: [
        // くちばしの付け根にかぶさる、短い羽
        ...pair([[2.2, -1.6, 2, -2.6, 16.8]].map(([x, y, a, b, z]) => plume(c.body, [S(x * 1.3, y + 3, -0.5), S(x * 1.2, y + 1.2, 0.2), V(a, b, z)], 1.5))),
        // 頬の羽
        ...pair([[13.8, -5, 20.8, -8.8], [12.8, -8.4, 18.2, -13.4]].map(([x, y, a, b]) => tuft(c.body, [V(x - 1, y, 7), V((x + a) / 2 + 0.8, (y + b) / 2 + 0.8, 4.4), V(a, b, -1.4)], 3.6, c.tuft))),
      ],
    }),
    moods: {
      normal: [{}, BROW.soft, { open: 0.05, smirk: 0.3 }],
      // 片方の眉だけを上げて見下ろす
      foul: [{}, (k) => lift(BROW.low, k > 0 ? 2.8 : 0, k > 0 ? 0.04 : -0.12), { open: 0.26, smirk: 1.5 }],
      happy: [{ shut: SMILE }, BROW.up, { open: 0.42, smirk: 0.6 }],
      scared: [null, null, { open: 0.5 }],
      dizzy: [null, null, { open: 0.24 }],
    },
  }),
  // ほめられたいイヌ：まるい鼻先、麻呂眉、出しっぱなしの舌
  wafuru: (c) => ({
    shape: { lumps: [[[4.8, 3.9, 5.4], [2.9, -7.6, 13], 2.8], [[3.8, 3.2, 5.4], [0, -4.8, 14.6], 3], [[3.8, 2.7, 3.8], [0, -11.2, 11.4], 2.4], cheek(11, 7)] },
    paint: [[c.belly, [6.4, 5.8, 9], [12.6, -10.6, 9], 0.24], [c.snout, [8.4, 5.8, 10], [0, -8.4, 14], 0.16], [c.snout, [2.4, 9, 9], [0, -1.6, 15], 0.34], [c.belly, [2.5, 1.9, 7], [6.6, 4.2, 15], 0.24], blush(0.42)],
    snout: [[0, -7.9, 6.8], 10.4],
    eyes: { at: [8.8, -3], r: [3.3, 3.5, 2.9], yaw: 20, skin: c.body },
    brow: '#6a2f1a',
    parts: (S, P) => ({ line: [stroke(P, INK, [[0, 2], [0, 1], [0, 0]], 0.28)], nose: nose(INK, P(0, 3.8, 0.4).toArray(), [3, 2.2, 2.1], { taper: 0.26 }), shiny: [] }),
    moods: {
      // うれしくて、舌がしまえない
      normal: [{}, null, (P) => ({ coat: NORMAL_W(P, 0.86), shiny: [sheet('#f58a9c', 8, 6, (u, v) => P((u - 0.5) * 2.7 * (0.72 + 0.28 * sin(Math.PI * Math.min(1, (1 - v) * 0.62 + 0.4))) + 0.1, -0.9 - (1 - v) * 2.9, 0.35 + 0.5 * sin(Math.PI * u) - (v === 0 ? 0.5 : 0)), (u, v) => (Math.abs(u - 0.5) < 0.07 ? 0.8 : 1) * (0.82 + 0.18 * (1 - v)))] })],
      // 遊びのつもりで、うなる。鼻にしわを寄せ、上の牙を2本ともむく
      foul: [{}, lift(BROW.low, 0.2, 0.02), (P) => { const m = openMouth(P, { from: [-6.6, 1.6], to: [6.6, 1.6], top: 0.6, low: 4.8, teeth: 6, bite: 0.5, fangs: [[0.17, 3.2], [0.83, 3.2]], tongue: true }); return { coat: [...m.coat, ...pair([stroke(P, '#a07a5c', [[1.6, 6.2], [2.6, 6.8], [3.7, 6.6]], 0.34)])], shiny: m.shiny }; }],
      happy: [{ shut: SMILE }, null, (P) => openMouth(P, { from: [-4.8, 0.8], to: [4.8, 0.8], top: 0.7, low: 5.4, tongue: true, fangs: [[0.14, 1.3], [0.86, 1.3]] })],
    },
  }),
  // 気まぐれなネコ：大きめの目、小さな鼻、ひげ、おでこのしま
  myaro: (c) => ({
    shape: { lumps: [[[4.1, 3.2, 4.6], [2.7, -8, 12.4], 2.4], [[2.6, 2.6, 4.4], [0, -5.2, 13.6], 3.2], [[3.3, 2.4, 3.4], [0, -11, 10.8], 2.4], cheek(10.8, 6.6)] },
    paint: [
      ...[[0, 1.25, 11, 6], [4.4, 1.1, 11, 4.6], [8.4, 1, 10.4, 3.6]].map(([x, w, y, h]) => ['#61748f', [w, h, 14], [x, y, 12], 0.34, 0.95]), // おでこのしま
      ...[[16.6, -3.4], [16.2, -7.6]].map(([x, y]) => ['#61748f', [4.6, 0.9, 9], [x, y, 5], 0.4, 0.9]), // 頬のしま
      [c.snout, [7.4, 5.2, 9], [0, -8.6, 13.4], 0.16], [c.snout, [2, 6.4, 9], [0, -3.4, 14.6], 0.36], blush(0.5),
    ],
    snout: [[0, -8, 6.2], 10],
    eyes: { at: [9, -3.4], r: [3.6, 3.9, 2.9], yaw: 21, skin: c.body },
    brow: '#4a5a73',
    parts: (S, P) => ({
      line: [stroke(P, INK, [[0, 2], [0, 1], [0, 0.1]], 0.26)], nose: nose('#f08a9c', P(0, 3.3, 0.1).toArray(), [1.8, 1.2, 1.2], { taper: 0.5, hole: 0 }), shiny: [],
      coat: bald(pair([[0.4, 3.2], [-1.4, 0.4]].map(([y, d]) => { const p = P(5, y, 0.2); return sweep(new THREE.Color('#ffffff'), [p, p.clone().add(V(6.4, d * 0.35 - 0.4, -2.4)), p.clone().add(V(12, d * 0.5 - 1.8, -6.6))], 0.32, { n: 7, sides: 5, shape: POINT }); }))),
    }),
    moods: {
      normal: [{}, null, (P) => lines(...NORMAL_W(P, 0.84))],
      // すました眉のまま、口の片端だけが裂けたように上がる
      foul: [{}, (k) => lift(BROW.low, k > 0 ? 1 : 0, 0), (P) => openMouth(P, { from: [-4.6, 0.6], to: [7, 3.6], top: 3, low: 5, lean: 0.62, fangs: [[0.2, 2.5], [0.74, 2.5], [0.4, -1.4], [0.58, -1.4]], tongue: true })],
      happy: [{ shut: SMILE }, null, (P) => openMouth(P, { from: [-3.6, 0.5], to: [3.6, 0.5], top: 1.2, low: 4, tongue: true, fangs: [[0.2, 1.2], [0.8, 1.2]] })],
    },
  }),
  // ホー先生：眼鏡の奥の黒い目、顔のまわりの羽の輪、眉から続く角のような羽
  hoo: (c) => ({
    shape: { lumps: [[[8.2, 8.2, 5], [7.4, -2, 11.2], 2.6], [[3, 3.2, 5], [0, -6.4, 13.6], 3], [[5, 3.6, 5], [8.4, 10.6, 4], 5], cheek(9.6, 6)] },
    paint: [['#8fbf9d', [9.4, 9.2, 12], [7.2, -2, 14], 0.1], ['#dbe8cc', [3.2, 5.2, 8], [0, -7.6, 15.4], 0.3]],
    beak: { at: [0, -6, 14.8], long: 6.8, wide: 3.3, tall: 3.1, hook: 5.4, color: '#f0ac2c', under: '#c98a1c' },
    eyes: { at: [8, -1.6], r: [3.3, 3.6, 2], yaw: 12, skin: '#286049', line: new THREE.Color('#1d4a36') },
    brow: new THREE.Color('#1d4a36'), browWidth: 1.5, browOut: 1.8,
    parts: () => ({
      coat: pair([
        // 顔のまわりの羽の輪
        ...Array.from({ length: 7 }, (_, i) => { const a = 0.95 - i * 0.42; const [x, y] = [cos(a), sin(a)]; return plume(c.body, [V(8.4 + x * 6.2, -1.4 + y * 7, 11.6 - x * 2.6), V(8.2 + x * 9.4, -1.4 + y * 9.6, 11.4 - x * 4.4), V(8 + x * 11.8, -1.4 + y * 12, 9 - x * 5.6)], 2.7, '#9dbf98'); }),
        // 角のような羽。眉のあたりから生えて、外へ立ち上がる
        ...[[4.6, 9.6, 12, 13, 26, 0, 3.6], [6.6, 11, 9, 16, 22.4, -1.4, 3.4], [8.6, 11, 5, 17.4, 18.6, -3, 3]].map(([x, y, z, a, b, d, w]) => tuft(c.body, [V(x, y, z), V((x + a) / 2 - 0.4, (y + b) / 2, (z + d) / 2 + 1.6), V(a, b, d)], w, '#286049')),
      ]),
    }),
    moods: {
      normal: [{}, [[-3.2, 9], [0, 9.6], [3.8, 8.2]], { open: 0 }],
      foul: [{}, [[-5.4, 5], [0, 7.6], [5.4, 10.4]], { open: 0.1 }],
      angry: [{}, [[-5.8, 2.8], [0, 6], [6, 10.6]], { open: 0.44 }],
      happy: [{ shut: SMILE }, [[-4, 9], [0, 10], [4.4, 8.6]], { open: 0.26 }],
      scared: [null, [[-4, 10.6], [0, 10], [4.4, 7.8]], { open: 0.4 }],
      dizzy: [null, null, { open: 0.2 }],
    },
  }),
};
const { cos, sin } = Math;

// 頬のばんそうこう。頬の丸みに沿わせる
function plaster(S) {
  const strip = (color, [a, b], [w, h], turn, up) => sheet(color, 10, 5, (u, v) => {
    const [p, q] = [(u - 0.5) * w, (v - 0.5) * h * Math.min(1, 0.5 + 2.6 * Math.min(u, 1 - u) ** 0.5)]; // 端は丸い
    const thick = Math.min(u, 1 - u) * Math.min(v, 1 - v) === 0 ? 0 : up;
    return S(a + p * cos(turn) - q * sin(turn), b + p * sin(turn) + q * cos(turn), thick);
  }, (u, v) => 0.9 + 0.1 * sin(Math.PI * v));
  const at = [12.6, -8.6];
  return [strip('#ffe0b4', at, [8.4, 2.9], 0.7, 0.4), strip('#ffe0b4', at, [8.4, 2.9], -0.75, 0.62), strip('#f3c288', at, [2.8, 2.6], -0.75, 0.8)];
}

// どの顔にも共通の表情。目は顔ごとの指定がなければこれを使う
const COMMON = {
  scared: { eye: { spark: 1.5, size: 0.9 }, brow: BROW.worry, mouth: (P) => openMouth(P, { from: [-3.6, -2], to: [3.6, -2], top: -1.4, low: 1.5, teeth: 5, bite: 0.3 }) },
  dizzy: { eye: { swirl: true }, brow: null, mouth: (P) => lines(stroke(P, INK, [[-3.8, -1.6], [-2.5, -0.6], [-1.25, -1.7], [0, -0.6], [1.25, -1.7], [2.5, -0.6], [3.8, -1.6]], 0.5)) },
};

// くちばし。上は動かず、下だけが表情で開く
function beakTop({ at: [x, y, z], long, wide, tall, hook, color }) {
  const g = sweep(color, [[x, y, z - 3], [x, y + 0.5, z + long * 0.35], [x, y - hook * 0.22, z + long * 0.75], [x, y - hook, z + long]], 1, { n: 14, sides: 14, out: V(0, 1, 0), shape: () => 1 });
  bill(g, 14, 14, [wide, tall], 1);
  return [g, ...pair([ball('#8a5a14', [0.42, 0.34, 0.9], [wide * 0.62, y + tall * 0.42, z + long * 0.26], [0, 14, 0], 8)])];
}
function beakLow({ at: [x, y, z], long, wide, tall, hook, under }, open) {
  const n = 10;
  const g = sweep(under, [[x, y - 0.4, z - 3], [x, y - 0.6, z + long * 0.3], [x, y - 0.8 - hook * 0.16, z + long * 0.76]], 1, { n, sides: 10, out: V(0, 1, 0), shape: () => 1 });
  bill(g, n, 10, [wide * 0.8, tall * 0.5], -1);
  g.translate(0, -y, -z).rotateX(open).translate(0, y, z);
  return g;
}
// 筒を、くちばしの断面（片側は丸く、合わせ目の側は平ら）と、先細りに整える
function bill(g, n, sides, [wide, tall], up) {
  const p = g.attributes.position;
  for (let j = 0; j <= n; j++) {
    const m = V(0, 0, 0);
    const ids = Array.from({ length: sides + 1 }, (_, i) => j * (sides + 1) + i);
    for (const i of ids.slice(0, sides)) m.add(V(p.getX(i), p.getY(i), p.getZ(i)));
    m.divideScalar(sides);
    const t = 0.5 - cos((Math.PI * j) / n) / 2;
    const k = Math.max(0.02, (1 - t ** 1.7) ** 0.72);
    for (const i of ids) {
      const [a, b] = [p.getX(i) - m.x, p.getY(i) - m.y];
      p.setXYZ(i, m.x + a * wide * k, m.y + b * (b * up > 0 ? tall : 0.5) * k, m.z + (p.getZ(i) - m.z) * tall * k);
    }
  }
  g.computeVertexNormals();
}

// 怯えたときの汗。額の右と、左のこめかみ
const sweat = (S) => [[14.8, 7.2, 2.1], [-15.6, 3, 1.7]].map(([x, y, r]) => sweep('#8fd4ff', [S(x, y - r * 1.2, 0.3), S(x, y, 0.8), S(x * 0.98, y + r * 2.4, 0.3)], r, { n: 8, sides: 8, flat: 0.8, shape: POINT }));

const pick = (v, k) => (typeof v === 'function' ? v(k) : v);

// 頭の形と、目の置き場所・向き。着せ替えで変わらないので、1体につき1度だけ求める
const SHAPES = {};
function carve({ shape: form, eyes: e, snout }) {
  const bare = clay(form);
  // 先に、目のないつるりとした面で目の位置を決め、そこを浅くくぼませて、玉を半分ほど埋める
  const at = bare.face(...e.at);
  const out = V(sin((e.yaw * Math.PI) / 180), -0.02, cos((e.yaw * Math.PI) / 180)).normalize();
  const socket = at.clone().addScaledVector(out, e.r[2] * 0.7);
  const shape = clay({ ...form, dents: [[[e.r[0] * 1.3, e.r[1] * 1.28, e.r[2] * 1.1], socket.toArray(), 1.8]] });
  return { bare, shape, at, out, P: snout && shape.wrap(...snout) };
}

// 顔を組み立てる。返すのは、頭の曲面と、いつも出ている部品と、表情ごとの部品の一覧
export function createFace(id, colors) {
  const f = FACES[id](colors);
  const { eyes: e } = f;
  const { bare, shape, at, out, P } = (SHAPES[id] ??= carve(f));
  const S = bare.face;
  const head = headGeometry(shape, colors.body, f.paint, [[[e.r[0] * 1.55, e.r[1] * 1.55, 7], at.toArray(), 0.28]]);
  const fixed = f.parts(S, P);
  const seat = at.clone().addScaledVector(out, -e.r[2] * 0.22);

  const eye = (look, k) => {
    const { coat, shiny } = eyeParts(e, look);
    const big = look.size ?? 1;
    const m = new THREE.Matrix4().compose(seat, new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), out), look.shut ? V(0.96, 0.96, 0.56) : V(big, big, big)); // 閉じた目は、まぶたのふくらみを浅くする
    return [coat, shiny].map((list) => list.map((g) => { g.applyMatrix4(m); return k < 0 ? mirror(g) : g; }));
  };
    const brow = (points, k, wide = 1) => {
    const g = sweep(f.brow, points.map(([x, y]) => S(e.at[0] + x, e.at[1] + y, f.browOut ?? 0.7 + 1.5 * wide * Math.max(0, 1 - Math.abs(y) / 6))), (f.browWidth ?? 1.05) * wide, { n: 10, sides: 6, flat: 0.7, shape: f.browWidth ? undefined : BRUSH });
    return k < 0 ? mirror(g) : g;
  };
  // 表情1つぶんの部品 { coat: 体表, shiny: つやのある物 }
  const mood = (name) => {
    const own = f.moods[name] ?? (name === 'angry' ? f.moods.foul : null);
    const base = COMMON[name];
    const wicked = name === 'foul' || name === 'angry';
    const parts = { coat: [], shiny: [] };
    for (const k of [1, -1]) {
      const [coat, shiny] = eye(pick(own?.[0] ?? base.eye, k), k);
      parts.coat.push(...coat);
      parts.shiny.push(...shiny);
      const line = pick(own?.[1] ?? base?.brow, k);
      if (line) parts.coat.push(brow(line, k, wicked ? 1.6 : 1)); // 悪い顔の眉は太い
    }
    const mouth = own?.[2] ?? base?.mouth;
    if (f.beak) {
      parts.shiny.push(beakLow(f.beak, mouth.open));
      const { at: [, y, z], wide } = f.beak;
      if (mouth.smirk) parts.shiny.push(...[1, -1].map((k) => { const s = k > 0 ? mouth.smirk : mouth.smirk * 0.5; return sweep(f.beak.under, [V(k * wide * 0.7, y - 0.4, z + 2.4), V(k * (wide + 0.9), y - 0.2 + s * 0.4, z + 1.2), V(k * (wide + 2.2), y + s * 2.2, z + 0.2)], 0.7, { n: 6, sides: 6, shape: POINT }); }));
    } else {
      const { coat, shiny } = mouth(P);
      parts.coat.push(...coat);
      parts.shiny.push(...shiny);
    }
    if (name === 'scared') parts.shiny.push(...sweat(S));
    return parts;
  };
  return { head, coat: [...(fixed.coat ?? []), ...bald([...(fixed.line ?? []), ...(fixed.nose?.line ?? [])])], shiny: [...(fixed.nose?.shiny ?? []), ...(fixed.shiny ?? []), ...(f.beak ? beakTop(f.beak) : [])], mood, moods: MOODS, S };
}

// 悪い顔のときに、額へ落ちる影の面（画像は textures.js の gloomTexture）
export function gloomPatch(S) {
  const g = new THREE.PlaneGeometry(1, 1, 14, 8);
  const { position: p } = g.attributes;
  for (let i = 0; i < p.count; i++) { const q = S(p.getX(i) * 36, 6.6 + p.getY(i) * 18, 0.35); p.setXYZ(i, q.x, q.y, q.z); }
  g.computeVertexNormals();
  return g;
}
