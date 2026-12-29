// 6体とホー先生の顔。頭の形・塗り分け・鼻や歯などの動かない部品と、表情ごとの目・眉・口を決める。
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
const BROW = {
  calm: [[-3.2, 6], [0.2, 7], [3.8, 5.8]],
  low: [[-4.6, 3.6], [0.4, 6.2], [5.6, 9.2]], // 目頭が下がる：悪い顔
  worry: [[-3.6, 9.4], [0.2, 8.8], [4.4, 6]], // 目頭が上がる：怯え
  up: [[-3, 7.8], [0.4, 9], [3.8, 7.6]],
  soft: [[-1.9, 8.4], [0.3, 8.9], [2.5, 7.7]], // 短く、目頭がわずかに上がる：ふだんのやわらかい眉
};
const lift = (list, dy, turn = 0) => list.map(([x, y]) => [x, y + dy + x * turn]);

// ふだんの目に共通：大きな瞳、下からの照り返し、大きめの光、やわらかい縁
const SWEET = { pupil: 0.77, glow: true, spark: 1.1, soft: true, heavy: 0.8 };
// 目の閉じ方
const SLEEP = [-0.02, -0.06, -0.5]; // すやすや閉じた、下がった線
const SMILE = [-0.3, 0, 0.95]; // 笑った、上がった線

const NORMAL_W = (P, s = 1, y = 0) => [[[0, y], [1.1 * s, y - 1.05 * s], [2.3 * s, y - 1.1 * s], [3.5 * s, y - 0.1]], [[0, y], [-1.1 * s, y - 1.05 * s], [-2.3 * s, y - 1.1 * s], [-3.5 * s, y - 0.1]]].map((l) => stroke(P, INK, l, 0.46));

// 1体ぶんの指定。c は characters.js の色
// eyes.sharp: 悪い顔と怒りのときの目の半径。ふだんの丸い目とは別に決めて、落差を作る
// shape: 頭の凹凸 / paint, dark: 塗り分けと陰（headGeometry） / eyes: 目の位置と作り / snout: 口の座標の [中心, 半径]
// parts(S, P): いつも出ている部品。S は顔全体、P は鼻先の面 / moods: 表情ごとの [目, 眉, 口]
const FACES = {
  // 負けず嫌いのウサギ：丸い黒目、ふっくらした鼻先、2本の前歯
  pyoko: (c) => ({
    shape: { lumps: [[[5, 4.2, 5.2], [3.2, -5.4, 13.2], 2.6], [[3.8, 3, 4], [0, -9.2, 12.4], 2.4], [[6.2, 5.2, 7], [11.4, -7, 7.6], 5]] },
    paint: [[c.snout, [8.6, 6.2, 9], [0, -6, 14], 0.2], [BLUSH, [4, 2.8, 7], [12.2, -7.2, 11], 0.6, 0.62]],
    snout: [[0, -6, 7], 10],
    eyes: { at: [8.7, -0.9], r: [4.1, 4.9, 2.7], sharp: [3.3, 4.3, 2.4], yaw: 17, skin: c.body, iris: '#c2405a' },
    brow: '#b98f98',
    parts: (S, P) => ({ line: [stroke(P, '#a8566a', [[0, 2.4], [0, 1.3], [0, 0.2]], 0.26)], nose: nose('#ef8aa0', P(0, 4, 0.1).toArray(), [2.5, 1.7, 1.6], { taper: 0.4 }), shiny: [] }),
    moods: {
      normal: [{ dot: true, glow: true, spark: 1.1 }, BROW.soft, (P) => mouthOf(openMouth(P, { from: [-1.8, 0.1], to: [1.8, 0.1], top: 0.2, low: 2.7, tongue: true, lip: 0.28 }), [-0.72, 0.72].map((x) => incisor(P, x, -0.75, [1.35, 1.5], 0.3)))],
      foul: [{ up: [0.3, 0.44, 0], low: [-0.72, 0.1, 0.05], gaze: [-0.22, -0.1], pupil: 0.52, size: 1.24, flick: 0.18, heavy: 1.35 }, BROW.low, (P) => mouthOf(openMouth(P, { from: [-6.4, -0.3], to: [7.2, 1], top: 1, low: 4.9, lean: 0.55, tongue: true }), [-0.4, 1.5].map((x) => incisor(P, x, -1.8, [1.9, 2.3], 0.45)))],
      happy: [{ shut: SMILE }, null, (P) => mouthOf(openMouth(P, { from: [-4.4, 0.6], to: [4.4, 0.6], top: 0.7, low: 5.2, tongue: true }), [-0.95, 0.95].map((x) => incisor(P, x, -0.9, [1.8, 2.1], 0.4)))],
    },
  }),
  // 無実の顔のモグラ：ほとんど開かない目、大きな桃色の鼻、突き出た前歯
  dogu: (c) => ({
    shape: { lumps: [[[5.6, 4.8, 6.6], [3.6, -5, 13.4], 3], [[5, 4, 6], [0, -2.4, 15.4], 3], [[4.4, 3, 4], [0, -9.6, 12.6], 2.4], [[6.6, 5.6, 7], [10.6, -6.6, 8.6], 5]] },
    paint: [[c.snout, [10, 7, 12], [0, -5.2, 15], 0.22], ['#f0b89a', [4.6, 3.8, 6], [0, -1.8, 20], 0.4, 0.7], [BLUSH, [4, 2.8, 7], [12.6, -7, 11], 0.6, 0.5]],
    snout: [[0, -5.6, 7], 11.4],
    eyes: { at: [9, -0.8], r: [4.4, 4.4, 2.6], sharp: [4.4, 4.2, 3], yaw: 22, skin: c.body, line: INK, iris: '#7a3f1f' },
    brow: '#4a2a1c',
    parts: (S, P) => ({ nose: nose('#f2a48f', P(0, 4, 0.6).toArray(), [4.4, 3.4, 3.4], { taper: 0.08, hole: 0.17 }), shiny: [...[-1.2, 1.2].map((x) => incisor(P, x, -3.1, [2.25, 3], 0.9))] }),
    moods: {
      normal: [{ shut: SLEEP }, BROW.soft, (P) => lines(stroke(P, INK, [[-3.1, -0.7], [-2.2, -1.5], [-1, -1.7], [0, -1.5], [1, -1.7], [2.2, -1.5], [3.1, -0.7]], 0.44))],
      // 細く開いた目の奥が光る。口は小さく笑うだけ
      foul: [{ up: [0.06, 0.2, 0], low: [-0.5, 0.12, -0.05], gaze: [-0.12, -0.2], pupil: 0.44, size: 1.24, heavy: 1.5, flick: 0.06 }, lift(BROW.low, -0.2, -0.2), (P) => openMouth(P, { from: [-7.2, 0.5], to: [7.8, 1.3], top: 1.7, low: 5.3, teeth: 9, bite: 0.86 })],
      happy: [{ shut: SMILE }, null, (P) => openMouth(P, { from: [-4.8, -0.2], to: [4.8, -0.2], top: 1, low: 5.4, tongue: true })],
    },
  }),
  // 人を食ったタヌキ：たれた目もとの模様、頬の毛、とぼけた眉
  tanukeru: (c) => ({
    shape: { lumps: [[[5, 4, 5.4], [3.3, -6, 13.2], 2.6], [[4, 3.4, 5.4], [0, -3.4, 14.4], 3], [[4, 2.8, 4], [0, -9.8, 12], 2.4], [[6.8, 5.8, 7], [11, -6.4, 7.8], 5]] },
    paint: [
      [c.paw, [6.8, 6, 9], [8.2, -0.4, 14], 0.16], [c.paw, [5, 4.2, 9], [12.6, -3.6, 11], 0.18], [c.belly, [4, 2.2, 8], [6.8, 8, 13], 0.3],
      [c.snout, [8.4, 5.6, 9], [0, -6.6, 14], 0.16], [c.snout, [3, 5, 9], [0, -2.4, 15], 0.3], [BLUSH, [3.8, 2.6, 7], [12.6, -8, 10], 0.6, 0.46],
    ],
    snout: [[0, -6, 7], 10],
    eyes: { at: [8.8, -1], r: [4.9, 5.3, 3.1], sharp: [4.7, 4.9, 3.2], yaw: 19, skin: c.paw, iris: '#d98a1f' },
    brow: INK,
    parts: (S, P) => ({
      line: [stroke(P, INK, [[0, 2.4], [0, 1.2], [0, 0]], 0.28)],
      nose: nose(INK, P(0, 4.3, 0.2).toArray(), [2.9, 2.1, 2], { taper: 0.34 }), shiny: [],
      coat: pair([[13.6, -3.4, 21.6, -5.6], [13.2, -7, 20.4, -10.6], [11.6, -10, 16.6, -14.4]].map(([x, y, a, b]) => tuft(c.body, [V(x - 1, y, 6), V((x + a) / 2 + 0.8, (y + b) / 2 + 0.7, 3.6), V(a, b, -2.4)], 4.6))),
    }),
    moods: {
      normal: [{ ...SWEET, up: [0.22, -0.12, 0.54], gaze: [-0.05, -0.07] }, BROW.soft, (P) => lines(...NORMAL_W(P, 0.82))],
      // 片目をぐっと細め、片側だけつり上げて笑う
      foul: [(k) => ({ up: k > 0 ? [0.42, 0.3, 0.06] : [0, 0.3, 0], low: k > 0 ? [-0.74, 0.1, 0] : [-0.46, 0.14, 0.1], gaze: [k * 0.2, -0.06], pupil: 0.5, size: 1.24, heavy: 1.4, flick: 0.14 }), (k) => lift(BROW.low, k > 0 ? 1.4 : -0.7, k > 0 ? 0 : -0.16), (P) => openMouth(P, { from: [-5.4, -0.2], to: [7, 3.2], top: 2.2, low: 5.6, lean: 0.58, teeth: 7, bite: 0.88, fangs: [[0.24, 2.2]] })],
      happy: [{ shut: SMILE }, null, (P) => openMouth(P, { from: [-4.6, 0.4], to: [4.6, 0.4], top: 0.8, low: 5, tongue: true, fangs: [[0.16, 1.4], [0.84, 1.4]] })],
    },
  }),
  // けんか腰のハリネズミ：とがって上を向いた鼻先、太い眉、への字口から出た牙
  hariki: (c) => ({
    shape: { lumps: [[[5.2, 4.6, 7], [0, -4, 14.4], 4.6], [[3.4, 3, 5], [0, -3, 18.4], 3.4], [[4, 3, 4.4], [2.8, -6.6, 13], 2.4], [[4, 2.8, 4], [0, -9.4, 12], 2.4], [[6.4, 5.4, 6.8], [10.4, -6.6, 8.6], 5]] },
    paint: [[c.snout, [7.8, 6, 12], [0, -5, 16], 0.24], [BLUSH, [4, 2.8, 7], [12.2, -7.2, 11], 0.6, 0.62]],
    snout: [[0, -5.6, 7], 11],
    eyes: { at: [8.9, -0.8], r: [4.8, 5.3, 3.1], sharp: [4.6, 4.7, 3.2], yaw: 19, skin: c.body, iris: '#b5482a' },
    brow: c.brow, browWidth: 1.35,
    parts: (S, P) => ({
      line: [stroke(P, INK, [[0, 1.6], [0, 0.6], [0, -0.4]], 0.26)],
      nose: nose(INK, [0, -2.2, 23.4], [3.2, 2.7, 2.7], { taper: 0.16, tilt: 0.16 }), shiny: [...plaster(S)],
    }),
    moods: {
      // 強がりは、太くて短い眉と、口の端からのぞく八重歯だけに残す
      normal: [{ ...SWEET, up: [0.3, -0.06, 0.58], gaze: [-0.06, -0.05] }, [[-2.3, 8], [0.2, 8.7], [2.7, 7.7]], (P) => ({ coat: NORMAL_W(P, 0.82, -0.4), shiny: [sweep('#fffdf4', [P(1.75, -1.1, 0.2), P(1.8, -2, 0.7), P(1.85, -3.1, 0.4)], 0.9, { n: 5, shape: POINT })] })],
      // 隠す気のない怒り顔。歯をむき出しにして食いしばる
      foul: [{ up: [0.24, 0.62, 0], low: [-0.62, 0.14, 0], gaze: [-0.3, -0.14], pupil: 0.4, size: 1.24, heavy: 1.7, flick: 0.24 }, lift(BROW.low, -0.6, 0.12), (P) => openMouth(P, { from: [-7.8, 0.9], to: [8.6, 2], top: 1.3, low: 6.2, teeth: 8, bite: 0.9, fangs: [[0.18, 2.6], [0.82, 2.6]] })],
      happy: [{ shut: SMILE }, BROW.up, (P) => openMouth(P, { from: [-5, 0.2], to: [5, 0.2], top: 1, low: 5.4, tongue: true, fangs: [[0.18, 1.5], [0.82, 1.5]] })],
    },
  }),
  // のんきなスカンク：細い鼻筋に白い線、垂れた閉じかけの目、長いまつげ
  puko: (c) => ({
    shape: { lumps: [[[4.2, 3.6, 5.4], [2.7, -5.6, 13.6], 2.4], [[3.4, 3.6, 5.6], [0, -2.6, 14.4], 3.4], [[3.6, 2.8, 4], [0, -9.2, 12], 2.4], [[6.6, 5.6, 7], [10.6, -6.6, 8.2], 5]] },
    paint: [['#ffffff', [2.7, 16.5, 30], [0, 15, -4], 0.14], [c.snout, [6.8, 5.2, 9], [0, -6, 14.4], 0.18], ['#ffffff', [1.7, 7, 9], [0, 1.6, 15], 0.3], [BLUSH, [4, 2.8, 7], [12.4, -7.4, 11], 0.6, 0.38]],
    snout: [[0, -5.8, 7], 10],
    eyes: { at: [8.8, -1.2], r: [4.5, 4.7, 2.6], sharp: [4.4, 4.7, 3.1], yaw: 19, skin: c.body, line: '#ffffff', iris: '#a05cc8' },
    brow: '#ffffff',
    parts: (S, P) => ({ line: [stroke(P, INK, [[0, 2.4], [0, 1.2], [0, 0]], 0.26)], nose: nose(INK, P(0, 4, 0.2).toArray(), [2.4, 1.8, 1.8], { taper: 0.34 }), shiny: [], coat: pair([[13.6, -4, 20.4, -6.8], [12.6, -7.6, 18, -12]].map(([x, y, a, b]) => tuft(c.body, [V(x - 1, y, 6), V((x + a) / 2 + 0.8, (y + b) / 2 + 0.6, 3.6), V(a, b, -2)], 4.2))) }),
    moods: {
      normal: [{ shut: [0, -0.1, -0.55], lashes: 2 }, BROW.soft, (P) => lines(...NORMAL_W(P, 0.8))],
      // 笑った形のままの目で、上目づかいに見る。悪いと思っていない顔
      foul: [{ up: [0.4, 0.3, 0.1], low: [-0.62, 0, 0.42], gaze: [-0.1, 0.12], pupil: 0.56, size: 1.24, heavy: 1.2, flick: 0.3 }, lift(BROW.low, 1, -0.2), (P) => openMouth(P, { from: [-6.6, 2.2], to: [7.2, 3], top: 3.6, low: 6.8, teeth: 7, bite: 0.8, fangs: [[0.2, 1.9]] })],
      happy: [{ shut: SMILE }, null, (P) => openMouth(P, { from: [-4, 0.5], to: [4, 0.5], top: 0.7, low: 4.8, tongue: true })],
    },
  }),
  // 皮肉屋のカラス：上から見下ろす半目、先の曲がった太いくちばし、頬の羽
  kuroe: (c) => ({
    shape: { lumps: [[[5.4, 4.8, 5], [0, -2.8, 13.2], 4], [[6.2, 5.2, 6.8], [10, -6, 8.4], 5], [[4, 3.4, 5], [0, 14.4, -2], 5]] },
    paint: [[c.belly, [6.6, 6.4, 8], [8.8, -1.4, 14], 0.3, 0.8], [BLUSH, [3.8, 2.6, 7], [12.6, -8, 10], 0.6, 0.28]],
    beak: { at: [0, -2.4, 13], long: 12, wide: 4.8, tall: 4.2, hook: 2.6, color: '#ffc431', under: '#e39a1b' },
    eyes: { at: [9.2, -0.6], r: [5, 5.4, 3.1], sharp: [4.8, 4.9, 3.1], yaw: 21, skin: c.belly, line: '#ffffff', iris: '#5f86d8' },
    brow: '#ffffff',
    parts: (S) => ({
      coat: [
        // くちばしの付け根にかぶさる、短い羽
        ...pair([[2.2, 1, 2, 0.2, 17.6]].map(([x, y, a, b, z]) => plume(c.body, [S(x * 1.3, y + 3, -0.5), S(x * 1.2, y + 1.2, 0.2), V(a, b, z)], 1.5))),
        // 頬の羽
        ...pair([[13.8, -3.6, 21, -7.4], [12.8, -7, 18.4, -12.2]].map(([x, y, a, b]) => tuft(c.body, [V(x - 1, y, 7), V((x + a) / 2 + 0.8, (y + b) / 2 + 0.8, 4.4), V(a, b, -1.4)], 3.6, c.tuft))),
      ],
    }),
    moods: {
      normal: [{ ...SWEET, up: [0.22, -0.08, 0.54], gaze: [-0.06, -0.06] }, BROW.soft, { open: 0.05, smirk: 0.3 }],
      // あごを上げて見下ろす。片方の眉だけを上げる
      foul: [(k) => ({ up: k > 0 ? [0.3, 0.36, 0] : [-0.04, 0.34, 0], low: [-0.72, 0.1, 0], gaze: [k * 0.18 - 0.06, -0.22], pupil: 0.44, size: 1.24, heavy: 1.5, flick: 0.16 }), (k) => lift(BROW.low, k > 0 ? 2 : 0.8, k > 0 ? 0 : -0.16), { open: 0.26, smirk: 1.5 }],
      happy: [{ shut: SMILE }, BROW.up, { open: 0.42, smirk: 0.6 }],
      scared: [null, null, { open: 0.5 }],
      dizzy: [null, null, { open: 0.24 }],
    },
  }),
  // ホー先生：眼鏡の奥の眠そうな目、顔のまわりの羽の輪、眉から続く角のような羽
  hoo: (c) => ({
    shape: { lumps: [[[8.4, 8.6, 5], [7.4, 1, 11.4], 2.6], [[3, 3.4, 5], [0, -4, 14.4], 3], [[5, 3.6, 5], [8.4, 10.6, 4], 5], [[6, 5, 6], [9, -6, 7], 5]] },
    paint: [['#8fbf9d', [9.6, 9.6, 12], [7.2, 0.8, 14], 0.1], ['#dbe8cc', [3.2, 5.6, 8], [0, -5, 16], 0.3]],
    beak: { at: [0, -3.6, 15.4], long: 7.6, wide: 3.5, tall: 3.4, hook: 6.4, color: '#f0ac2c', under: '#c98a1c' },
    eyes: { pos: [7.8, 1.8, 19.7], r: [4.9, 5, 1.7], yaw: 16, rimless: true, skin: '#286049', line: new THREE.Color('#1d4a36'), iris: '#8a5a1e' },
    brow: new THREE.Color('#1d4a36'), browWidth: 1.5,
    parts: () => ({
      coat: pair([
        // 顔のまわりの羽の輪
        ...Array.from({ length: 7 }, (_, i) => { const a = 0.95 - i * 0.42; const [x, y] = [cos(a), sin(a)]; return plume(c.body, [V(8.4 + x * 6.2, 0.8 + y * 7, 11.6 - x * 2.6), V(8.2 + x * 9.4, 0.8 + y * 9.6, 11.4 - x * 4.4), V(8 + x * 11.8, 0.8 + y * 12, 9 - x * 5.6)], 2.7, '#9dbf98'); }),
        // 角のような羽。眉のあたりから生えて、外へ立ち上がる
        ...[[4.6, 9.6, 12, 13, 26, 0, 3.6], [6.6, 11, 9, 16, 22.4, -1.4, 3.4], [8.6, 11, 5, 17.4, 18.6, -3, 3]].map(([x, y, z, a, b, d, w]) => tuft(c.body, [V(x, y, z), V((x + a) / 2 - 0.4, (y + b) / 2, (z + d) / 2 + 1.6), V(a, b, d)], w, '#286049')),
      ]),
    }),
    moods: {
      normal: [{ ...SWEET, up: [0.1, -0.1, 0.48], gaze: [0, -0.08], pupil: 0.72, heavy: 1 }, [[-3.2, 9.8], [0, 10.4], [3.8, 9]], { open: 0 }],
      foul: [{ up: [0.2, 0.34, 0], gaze: [-0.12, -0.1], pupil: 0.5, heavy: 1.3 }, [[-5.4, 6.6], [0, 9], [5.4, 11.4]], { open: 0.1 }],
      angry: [{ up: [0.4, 0.56, 0], low: [-0.8, 0.1, 0], gaze: [-0.16, -0.08], pupil: 0.44, iris: '#ff5a45', heavy: 1.9 }, [[-5.6, 5.8], [0, 9], [5.8, 12.2]], { open: 0.44 }],
      happy: [{ shut: SMILE }, [[-4, 9.8], [0, 10.8], [4.4, 9.4]], { open: 0.26 }],
      scared: [null, [[-4, 11.4], [0, 10.8], [4.4, 8.6]], { open: 0.4 }],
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
  const at = [12.4, -7.5];
  return [strip('#ffe0b4', at, [8.4, 2.9], 0.7, 0.4), strip('#ffe0b4', at, [8.4, 2.9], -0.75, 0.62), strip('#f3c288', at, [2.8, 2.6], -0.75, 0.8)];
}

// どの顔にも共通の表情。目は顔ごとの指定がなければこれを使う
const COMMON = {
  scared: { eye: { pupil: 0.28, size: 1.08, gaze: [0, -0.04] }, brow: BROW.worry, mouth: (P) => openMouth(P, { from: [-4, -2.2], to: [4, -2.2], top: -1.5, low: 1.7, teeth: 5, bite: 0.3 }) },
  dizzy: { eye: { swirl: true, size: 1.02, pupil: 0.52 }, brow: null, mouth: (P) => lines(stroke(P, INK, [[-4, -1.6], [-2.6, -0.6], [-1.3, -1.7], [0, -0.6], [1.3, -1.7], [2.6, -0.6], [4, -1.6]], 0.5)) },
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
  // 先に、目のないつるりとした面で目の位置を決め、そこを浅くくぼませる
  const at = e.pos ? V(...e.pos) : bare.face(...e.at);
  const out = V(sin((e.yaw * Math.PI) / 180), 0.04, cos((e.yaw * Math.PI) / 180)).normalize();
  const socket = at.clone().addScaledVector(out, e.r[2] * 0.62);
  const shape = e.pos ? bare : clay({ ...form, dents: [[[e.r[0] * 1.24, e.r[1] * 1.22, e.r[2]], socket.toArray(), 1.8]] });
  return { bare, shape, at, out, P: snout && shape.wrap(...snout) };
}

// 顔を組み立てる。返すのは、頭の曲面と、いつも出ている部品と、表情ごとの部品の一覧
export function createFace(id, colors) {
  const f = FACES[id](colors);
  const { eyes: e } = f;
  const { bare, shape, at, out, P } = (SHAPES[id] ??= carve(f));
  const S = bare.face;
  const head = headGeometry(shape, colors.body, f.paint, e.pos ? [] : [[[e.r[0] * 1.5, e.r[1] * 1.5, 7], at.toArray(), 0.2]]);
  const fixed = f.parts(S, P);
  const seat = at.clone().addScaledVector(out, -e.r[2] * 0.1 - 0.6);

  const eye = (look, k, wicked) => {
    const { coat, shiny } = eyeParts({ ...e, r: wicked ? e.sharp ?? e.r : e.r, iris: look.iris ?? e.iris }, look, k);
    const big = look.size ?? 1;
    const m = new THREE.Matrix4().compose(seat, new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), out), look.shut && !e.pos ? V(0.96, 0.96, 0.56) : V(big, big, big)); // 閉じた目は、まぶたのふくらみを浅くする
    return [coat, shiny].map((list) => list.map((g) => { g.applyMatrix4(m); return k < 0 ? mirror(g) : g; }));
  };
  const eyeAt = e.at ?? [7.4, 1];
  const brow = (points, k, wide = 1) => {
    const g = sweep(f.brow, points.map(([x, y]) => S(eyeAt[0] + x, eyeAt[1] + y, e.pos ? 1.6 : 0.5)), (f.browWidth ?? 1.05) * wide, { n: 10, sides: 6, flat: 0.7, shape: f.browWidth ? undefined : BRUSH });
    return k < 0 ? mirror(g) : g;
  };
  // 表情1つぶんの部品 { coat: 体表, shiny: つやのある物 }
  const mood = (name) => {
    const own = f.moods[name] ?? (name === 'angry' ? f.moods.foul : null);
    const base = COMMON[name];
    const wicked = name === 'foul' || name === 'angry';
    const parts = { coat: [], shiny: [] };
    for (const k of [1, -1]) {
      const [coat, shiny] = eye(pick(own?.[0] ?? base.eye, k), k, wicked);
      parts.coat.push(...coat);
      parts.shiny.push(...shiny);
      const line = pick(own?.[1] ?? base?.brow, k);
      if (line) parts.coat.push(brow(line, k, wicked ? 1.45 : 1)); // 悪い顔の眉は太い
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
