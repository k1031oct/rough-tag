// キャラクターを基本形状で組み立てる。原点は足元、正面は +Z、1単位 = ロジックの1px。
// coat は模様の付いた体表、gloss はつやのある部品（鼻・小物）。顔（頭の形・目・鼻・口）は faces.js で彫る。
import * as THREE from 'three';
import { coat, fuzz, gloss, horn } from './materials.js';
import { ball, box, cone, dome, merge, pill, quills, ring, shade, starGeometry, tinted, tube, tufts } from './shapes.js';
import { accessoryParts, skinOf } from './cosmetics.js';
import { createFace, gloomPatch } from './faces.js';
import { assemble, carveBody, dressBody, region } from './flesh.js';
import { ear, sweep, PLUME } from './sculpt.js';
import { MOODS, gloomTexture } from './textures.js';


// 頭の部品は、頭の中心を (0,0,0) として並べる。体の部品（garb）は、付ける骨の位置を (0,0,0) とする
// build: 体全体の [幅, 高さ, 奥行き] の倍率。遠目の輪郭を変える（当たり判定は全員同じ）
// figure: 体つき（figure 関数） / patch: 体の塗り分け [色, 半径, 中心, ぼかし, 濃さ]。中心は足元から
// muzzle: 鼻先のおよその [半径, 中心]。毛の房を植えない範囲 / snout: 鼻先の色
// soft: 色に混ぜる乳白色の割合（省略時は SOFT）
export const LOOKS = {
  pyoko: {
    mark: 'plain', snout: '#f8ecea', muzzle: [[8.4, 6, 7], [0, -8, 13.2]],
    body: '#fbf6f0', belly: '#ffffff', paw: '#f6e9e6', foot: '#f3e3e1',
    build: [0.93, 1.06, 0.94],
    figure: { hip: 13.4, foot: [5, 3.7, 8.8], tail: [[0, 9, -10, 4.5, '#ffffff'], [0, 10.5, -14.5, 6.2, '#ffffff'], [0, 11, -15.5, 6]] },
    patch: [['#ffffff', [9, 9.5, 9], [0, 9, 12], 0.25]],
    // 長い耳。左耳だけ、途中でぺたんと折れている
    ears: {
      at: [6.5, 13, -1],
      coat: (k) => [k > 0 ? ear('#fbf6f0', '#f5a3b4', { h: 37, w: 6.4, d: 3.8, slim: 0.5, n: 14 }) : ear('#fbf6f0', '#f5a3b4', { h: 38, w: 6, d: 3.6, slim: 0.5, n: 20, bend: (t) => -2.2 * rise(t, 0.26, 0.74) })],
      spread: 0.16,
    },
    garb: { chest: () => [ring('#dc3440', 9.8, 4, [0, 4.4, 0.8], [84, 0, 0], [1, 1, 0.82]), ball('#c22a37', [4.6, 4.3, 4], [-7.6, 2.4, 10.4])] },
    cape: { at: [-5, 19.4, -9], gloss: () => [box('#dc3440', [9, 2.4, 27], [0, 0, -13.5], undefined, 1.2), box('#ffffff', [9.2, 2.6, 3], [0, 0, -20.5], undefined, 1), box('#dc3440', [7, 2.2, 19], [5, 1, -9.5], [0, -16, 0], 1.1)] },
  },
  dogu: {
    mark: 'plain', snout: '#a9744d', muzzle: [[9.4, 7, 8], [0, -7.4, 13]], build: [1.04, 1, 1.04], soft: 0.08,
    body: '#8f5533', belly: '#c89a6c', paw: '#8f5533', foot: '#e9b192',
    // 掘るための平たい手
    figure: { hip: 14.6, arm: 4.4, fist: { r: [7.6, 7.4, 3.4], at: [0.4, -4.6, 1.6], hue: '#f0b89a' }, tail: [[0, 7, -11, 2.6, '#c98a6d'], [0, 8, -15, 2.2, '#c98a6d'], [0, 9.4, -18.5, 1.5]] },
    patch: [['#c89a6c', [9.6, 9, 9], [0, 8.6, 12.4], 0.2]],
    garb: { handR: claws, handL: claws },
    head: {
      gloss: () => [
        // ヘルメットとランプ
        dome('#ffc21f', 14.6, [0, 8.6, -0.4], [4, 0, 0], [1, 0.98, 1]), ring('#e09a10', 15, 1.9, [0, 9, -0.4], [94, 0, 0]),
        tube('#5b5568', 5.2, 6, 6, [0, 14.4, 12.8], [74, 0, 0]), ball('#fffbd6', [4.9, 4.9, 2.6], [0, 15.4, 16], [-16, 0, 0]),
      ],
    },
  },
  tanukeru: {
    mark: 'plain', snout: '#fff3da', muzzle: [[8.6, 6, 7], [0, -8, 13]], build: [1.12, 1, 1.12], soft: 0.08,
    body: '#e0a233', belly: '#fff6e2', paw: '#6f4a26', foot: '#6f4a26',
    figure: { hip: 15, tummy: 1.1, tail: [[0, 7, -10.5, 4.6, '#e0a233'], [0, 8, -17, 7.4, '#6f4a26'], [0, 12, -23, 8.8, '#e0a233'], [0, 18.6, -26.4, 8.4, '#6f4a26'], [0, 25.5, -26, 6.2]] },
    patch: [['#fff6e2', [10, 9.6, 9.6], [0, 9, 13], 0.16]],
    head: {
      gloss: () => [
        // 頭の葉っぱ
        ball('#46b93f', [11.6, 1.8, 17.4], [0, 18, 2], [-14, 24, 0]), pill('#2a8234', 1.1, 28, [0, 19.6, 2], [76, 24, 0]),
      ],
    },
    ears: { at: [12, 11, -1], coat: () => [ear('#6f4a26', '#e0a233', { h: 12, w: 6.6, d: 3.8, slim: 0.5 })], spread: 0.35 },
  },
  hariki: {
    mark: 'plain', face: { brow: '#6b452c' }, snout: '#f8e8c6', muzzle: [[7.6, 6, 9], [0, -7.2, 14]], build: [1.03, 0.96, 1.04], soft: 0.1, urchin: true,
    body: '#f3dfb6', belly: '#fff3d6', paw: '#e2b885', foot: '#cf9d68',
    figure: { hip: 14 },
    patch: [['#fff3d6', [9, 9, 9], [0, 9, 12.4], 0.25]],
    head: { quills: () => mane() },
    saddle: () => saddle(),
    ears: { at: [13, 9.5, 7], coat: () => [ear('#e2b885', '#f5b9a0', { h: 9.6, w: 5.2, d: 3, slim: 0.48 })], spread: 0.4 },
  },
  puko: {
    mark: 'plain', snout: '#e9e2f2', muzzle: [[7.4, 5.6, 7], [0, -7.8, 13.2]], build: [0.95, 0.95, 0.95], soft: 0.08,
    body: '#4b3673', belly: '#6d6285', paw: '#352c49', foot: '#352c49',
    // 大きなふさふさのしっぽ。白い筋が背中から先まで通る
    figure: { hip: 14.2, cell: 2, tail: [[0, 8, -10.5, 5], [0, 12, -18, 8.6], [0, 24, -24, 11.6], [0, 40, -24.5, 13.4], [0, 54, -18, 12.4], [0, 62, -7, 8.4]], stripe: '#ffffff' },
    patch: [['#6d6285', [9, 9, 9], [0, 8.8, 12.4], 0.25]],
    head: {
      // 耳もとの花は、本人いわく「においけし」
      gloss: () => [...[0, 1, 2, 3, 4].map((i) => ball('#ff9fd0', [3.3, 3.3, 1.6], [13.6 + Math.cos(i * 1.257) * 3.7, 10.6 + Math.sin(i * 1.257) * 3.7, 9], [0, 36, 0], 10)), ball('#ffe04a', [2.3, 2.3, 2], [13.8, 10.6, 9.8], undefined, 10)],
    },
    ears: { at: [12, 11, 0], coat: () => [ear('#4b3673', '#a88fc4', { h: 10.8, w: 5.8, d: 3.4, slim: 0.5 })], spread: 0.3 },
  },
  kuroe: {
    base: 'feather', tuft: '#3d4973', build: [0.95, 1.05, 0.96], soft: 0.06,
    body: '#223c78', belly: '#4a5887', paw: '#223c78', foot: '#f4b52e',
    figure: { hip: 13.2, wing: 1, plume: '#4d5c8e', foot: [5.2, 2.9, 7.4], tail: [[0, 8, -9.5, 4], [0, 9.6, -15, 3.4], [0, 15.4, -33, 3]], fan: true },
    patch: [['#4a5887', [9, 10, 9], [0, 9, 12.4], 0.3]],
    head: {
      // 逆立った冠羽。額から生えて、後ろへ流れる
      coat: () => [[0, 0, 32, -13, 4.2, '#223c78'], [2.4, 8.6, 27.6, -14, 3.6, '#3d4973'], [-2.4, -8.6, 27.6, -14, 3.6, '#3d4973'], [4.6, 13.4, 20.6, -13, 3, '#223c78'], [-4.6, -13.4, 20.6, -13, 3, '#223c78']]
        .map(([x, a, y, z, w, color]) => sweep(color, [[x * 0.8, 13, 6], [x + a * 0.2, 18, 2], [x + (a - x) * 0.6, (18 + y) / 2 + 2, -5], [a, y, z]], w, { n: 9, sides: 7, flat: 0.4, shape: PLUME, tip: '#4d5c8e' })),
    },
    // 白い襟羽
    garb: { chest: () => [ring('#ffffff', 9.4, 3.2, [0, 4.6, 0.8], [84, 0, 0]), ...[-26, 0, 26].map((r) => ball('#ffffff', [3.4, 3.6, 2], [r * 0.22, 1.4, 11 - Math.abs(r) * 0.05], [-10, r, 0]))] },
  },
  wafuru: {
    mark: 'plain', snout: '#fff2dd', muzzle: [[8.6, 6, 7.4], [0, -7.8, 13.6]], build: [1.02, 1, 1.02], soft: 0.08,
    body: '#d9693a', belly: '#fff0d8', paw: '#fff0d8', foot: '#fff0d8',
    // くるんと巻いたしっぽ
    figure: { hip: 14.2, foot: [5.6, 3.9, 7.6], tail: [[0, 9, -10, 4.4], [0, 15, -16, 5.4], [0, 22.6, -16.4, 5.6, '#fff0d8'], [1.4, 25, -10.4, 5, '#fff0d8'], [2.4, 20.6, -7.2, 3.2]] },
    patch: [['#fff0d8', [9.4, 10, 9.4], [0, 9.4, 12.6], 0.16]],
    // 垂れ耳。付け根から外へ折れて、頬の横へ下がる。くぼみは内側を向く
    ears: { at: [12.8, 11.4, 1.6], coat: (k) => [flop(k, '#b34f28', '#e8a07c')], spread: 0.12 },
    // 青い首輪と、骨の形の名札
    garb: { chest: () => [ring('#2fa7b8', 9.6, 2.3, [0, 4.2, 0.8], [84, 0, 0]), pill('#ffd23f', 1.5, 3.4, [0, 0.2, 12.4], [0, 0, 90]), ...[-1, 1].flatMap((k) => [ball('#ffd23f', [1.7, 1.7, 1.3], [k * 2.3, 1.2, 12.4], undefined, 10), ball('#ffd23f', [1.7, 1.7, 1.3], [k * 2.3, -0.9, 12.4], undefined, 10)])] },
  },
  myaro: {
    mark: 'plain', snout: '#ffffff', muzzle: [[7.6, 5.4, 7], [0, -7.8, 13.2]], build: [0.96, 1.01, 0.96], soft: 0.08,
    body: '#8ea3bd', belly: '#ffffff', paw: '#ffffff', foot: '#ffffff',
    // 長くて細い、先のまるいしっぽ
    figure: { hip: 13.4, tail: [[0, 7, -10, 3.8], [0, 7, -18, 3.9, '#61748f'], [3, 11, -25, 3.9], [7, 20, -27, 4, '#61748f'], [9, 29, -24, 4.2], [7, 35, -20, 4, '#61748f'], [4.4, 37, -18, 3.4]] },
    patch: [['#ffffff', [8.6, 9.4, 9.4], [0, 9.2, 12.4], 0.16], ['#61748f', [20, 1.5, 9], [0, 14, -13], 0.4, 0.9], ['#61748f', [20, 1.5, 9], [0, 9, -14], 0.4, 0.9]],
    ears: { at: [11.4, 11.6, 1], coat: () => [ear('#8ea3bd', '#f5b6c0', { h: 15.5, w: 8.4, d: 4, slim: 1.25, flare: 0.2 })], spread: 0.32 },
    // 黄色いリボンと鈴
    garb: { chest: () => [ring('#ffd23f', 9.4, 1.9, [0, 4.3, 0.8], [84, 0, 0]), ball('#ffb81f', [3, 3, 3], [0, 1.2, 11.2], undefined, 14), box('#8a5a14', [3.4, 0.7, 0.8], [0, 0.4, 14.1], undefined, 0.3)] },
  },
  hoo: {
    base: 'feather',
    body: '#33775a', belly: '#dbe8cc', paw: '#33775a', foot: '#f0ac2c',
    figure: { hip: 13.8, wing: 0.86, plume: '#286049', foot: [5.2, 2.9, 6.8], tail: [[0, 7, -10, 4], [0, 7, -15, 3.4, '#286049'], [0, 8.4, -19, 2.4]] },
    patch: [['#dbe8cc', [9.6, 10, 9], [0, 9, 12.4], 0.18], ...[[0, 12.4], [3.6, 12.4], [1.8, 8.6], [5.6, 8.6], [0, 4.8], [3.6, 4.8]].map(([x, y]) => ['#9dbf98', [1.25, 1.25, 9], [x, y, 13], 0.35, 0.8])],
    head: {
      gloss: () => [
        ring('#e8c35a', 7.6, 1.3, [7.8, -1.6, 17.2], [0, 16, 0]), ring('#e8c35a', 7.6, 1.3, [-7.8, -1.6, 17.2], [0, -16, 0]), pill('#e8c35a', 1, 2.6, [0, -0.4, 18.6], [0, 0, 90]),
      ],
    },
    lens: true,
  },
};
// イヌの垂れ耳。前を向いて作った耳を、裏返して使う
function flop(k, color, inner) {
  const g = ear(color, inner, { h: 25, w: 6.4, d: 3.2, cup: 1, slim: 0.46, n: 22, bend: (t) => -k * (0.7 + 2.3 * rise(t, 0.04, 0.36)) });
  g.rotateY(Math.PI);
  g.userData.fur.rotateY(Math.PI);
  return g;
}
// 平たい手の爪
function claws() { return [-4.4, 0, 4.4].map((x) => pill('#fff2e4', 1.9, 2.8, [x + 0.4, -11 + Math.abs(x) * 0.28, 2.4], undefined, [1, 1, 0.8])); }

// 体つき。頭が大きく、手足が短く、おしりと太ももが重い、幼児の体。骨の位置と、そこに付ける肉を返す
// hip: おしりの半径 / tummy: おなかのふくらみの倍率 / arm: 腕の太さ / fist: 手の形 / foot: 足先の半径 / tail: しっぽの節 [x, y, z, 太さ, 色] / wing: 翼の大きさ
export function figure(s) {
  const { hip = 14, tummy = 1, arm = 4, fist = null, foot = [5.4, 3.8, 7.4], tail, cell, wing = 0, plume, fan = false } = s.figure;
  const frame = { arm: { at: [hip * 0.56, 18.6, 0.6], wrist: [0, -7, 0.6], open: wing ? 0.8 : 1 }, leg: { at: [hip * 0.55, 7.2, 1], ankle: [0.6, -3.2, 0.8] }, tail, cell };
  const parts = [
    { bone: 'hips', at: [0, 1, 0], r: [hip * 1.09, 8.4, hip * 0.98], k: 1 },
    { bone: 'hips', at: [0, 3.6, 2.6], r: [hip * 0.86 * tummy, 8, hip * 0.78 * tummy], k: 5 },
    { bone: 'chest', at: [0, 2, 0], r: [hip * 0.6, 7.4, hip * 0.55], k: 7 },
    // 太もも → 足首 → 足先
    { bone: 'leg', at: [0.4, 0, 1], to: [0.8, -3.4, 1.4], r: [7.2, 5.4], k: 3.5 },
    { bone: 'foot', at: [0.6, -(4 - foot[1]) - 0.1, 2.6], r: foot, k: 2, hue: s.foot },
  ];
  if (wing) {
    const w = wing;
    parts.push(
      { bone: 'arm', at: [0.4, -5 * w, -0.4], r: [3 * w, 7.6 * w, 6.4 * w], turn: [10, 0, 0], k: 3 },
      ...[[3.4, -9.6, 14], [0, -11, -4], [-3.6, -10, -24]].map(([z, y, turn]) => ({ bone: 'hand', at: [0.3, (y + 7) * w, (z - 1.4) * w], r: [2 * w, 6.4 * w, 2.9 * w], turn: [-turn, 0, 0], k: 1.6, hue: plume })),
    );
  } else {
    parts.push(
      { bone: 'arm', at: [0, 0, 0], to: [0, -7, 0.6], r: [arm + 0.5, arm], k: 4 },
      fist ? { bone: 'hand', k: 2, ...fist } : { bone: 'hand', at: [0, -1.6, 0.5], r: [arm + 0.5, arm + 0.3, arm + 0.6], k: 2, hue: s.paw },
    );
  }
  if (fan) for (const k of [-1, 1]) parts.push({ bone: 'tail1', single: true, free: true, at: [k * 6, 13.4, -25], r: [4.8, 2, 14.5], turn: [16, k * -28, 0], k: 1.6, hue: plume });
  return { frame, parts };
}

const TIP = '#ffa24d'; // 長い針の先の色
// ハリキの針。どれも、すき間から体のクリーム色が見えないよう、針の下にこげ茶の地肌を敷く
const PELT = ['#6b452c', '#6b452c', '#8c6040'];
const pelt = (r, at) => shade(ball('#6b452c', r, at, undefined, 26), () => 0.42);
const rise = (v, a, b) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
// 頭：生え際は短く寝かせ、てっぺんから後ろへ長くする。耳の後ろまでで止め、顔には生やさない
function mane() {
  const [size, at] = [[17.9, 16.3, 15.4], [0, 0.6, -1.8]];
  const long = (n) => {
    const edge = 0.3 - Math.max(0, n.y) * 0.16 - n.z; // 生え際からの奥行き
    return edge < 0 || n.y < -0.62 || (n.y < -0.3 && n.z > -0.2) ? 0 : 9 + 8 * rise(edge, 0, 0.5);
  };
  return [pelt(size, at), quills(size, at, 440, long, { colors: PELT, tip: TIP, comb: [0, -0.05, -0.72], wild: 0.17 })];
}
// 背中：頭の針の下から、お尻へ向けて寝かせる
function saddle() {
  const [size, at] = [[12.4, 9.4, 10.4], [0, 11, -4.4]];
  return [pelt(size, at), quills(size, at, 210, (n) => (n.z > -0.12 || n.y < -0.72 ? 0 : 6 + 5 * rise(-n.z, 0.12, 0.6)), { colors: PELT, tip: TIP, thick: 1.5, comb: [0, -0.35, -0.2], wild: 0.16 })];
}
// ハリ玉ロール：全身を包む、まんまるの針の玉
const burr = () => [pelt([23, 23, 23], [0, 0, 0]), quills([22.6, 22.6, 22.6], [0, 0, 0], 330, () => 17, { colors: PELT, tip: TIP, thick: 2.1, wild: 0.16, sag: 0 })];

// 頭は等身大で組み、少し横につぶして、体の上にのせる
const HEAD_Y = 34.4;
const SQUASH = [1.24, 1.05, 1.12];
const SOFT = 0.2; // 色に混ぜる乳白色の割合

// 毛の房（shapes.js の tufts）を植えるキャラと、部位ごとの毛の流れ。口元と足先には植えない。針のハリキと、羽のクロエ・ホー先生にはない
// tail が null のしっぽには植えない
const FUZZ_DENSITY = 0.22;
const FUZZ = {
  pyoko: { ears: [0, 0.6, 0], tail: [0, 0, -0.6] },
  dogu: { tail: null },
  tanukeru: { ears: [0, 0.6, 0], tail: [0, 0.6, -0.6] },
  puko: { ears: [0, 0.6, 0], tail: [0, 0.6, -0.3] },
  wafuru: { ears: [0, -0.6, 0], tail: [0, 0.6, -0.3] },
  myaro: { ears: [0, 0.6, 0], tail: [0, 0.6, -0.3] },
};

// look: 着せ替え { skin, accessory }（cosmetics.js）
export function createCharacter(id, look) {
  const skin = skinOf(id, look);
  const base = LOOKS[id];
  const extra = accessoryParts(id, look);
  return tinted(skin.colors, () => build(id, { ...base, mark: skin.mark ?? base.mark, face: { ...base.face, ...skin.face } }, extra, FUZZ[id]), base.soft ?? SOFT);
}

function build(id, s, extra, furry) {
  const root = new THREE.Group(); // 位置と向き
  const pose = new THREE.Group(); // 転倒などの姿勢
  const body = new THREE.Group(); // 弾み・傾き
  root.add(pose);
  pose.add(body);
  const skin = coat({ base: s.base, mark: s.mark });
  const shine = gloss();
  const hairs = furry && fuzz({ base: s.base, mark: s.mark });
  const fringe = []; // 毛の房。画質を下げたら隠す
  const joint = (parent, at, coated, shiny, hair = {}, spiny = null) => {
    const g = new THREE.Group();
    g.position.set(...at);
    for (const [parts, material] of [[coated, skin], [shiny, shine], [spiny, spiny && horn()]]) {
      if (!parts?.length) continue;
      const m = new THREE.Mesh(merge(parts), material);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
    if (furry && hair && coated?.length) {
      const m = new THREE.Mesh(tufts(coated.filter((o) => o.userData.fur !== null).map((o) => o.userData.fur ?? o), FUZZ_DENSITY, hair.comb, hair.keep), hairs);
      m.receiveShadow = true; // 影は落とさない（体の影と見分けがつかない）
      g.add(m);
      fringe.push(m);
    }
    parent.add(g);
    return g;
  };

  // 体：骨を組み、ひと続きの皮をかぶせる。頭の下になる首まわりと、地面に近い内側は、あらかじめ暗く塗っておく
  const made = carveBody(id, figure(s));
  const { bones, cover } = assemble(made, body);
  const { stripe } = s.figure;
  const hide = dressBody(made, s.body, [...s.patch, ...(stripe ? [[stripe, [3.4, 80, 50], [0, 60, -62], 0.14]] : [])], (x, y, z) => 1 - (z > -9 ? 0.34 * Math.min(1, Math.max(0, (y - 14.5) / 6)) : 0));
  const flesh = cover(hide, coat({ base: s.base, mark: s.mark })); // 骨の付く皮は、付かない部品と材質を分ける（使い回すと、毎コマ切り替えが起きる）
  flesh.castShadow = flesh.receiveShadow = true;
  if (furry) {
    const down = fuzz({ base: s.base, mark: s.mark });
    for (const [keep, comb] of [[(zone) => zone !== 'tail' && !zone.startsWith('leg'), [0, -1, 0]], [(zone) => zone === 'tail', furry.tail]]) { // 足先には植えない
      if (comb === null) continue;
      const part = region(made, hide, keep);
      if (!part.index.count) continue;
      const m = cover(tufts([part], FUZZ_DENSITY, comb), down);
      m.receiveShadow = true;
      fringe.push(m);
    }
  }
  for (const [bone, parts] of Object.entries(s.garb ?? {})) joint(bones[bone], [0, 0, 0], null, parts());
  if (s.saddle) joint(body, [0, 0, 0], null, null, null, s.saddle());

  const chin = (list) => list.map((g) => shade(g, (x, y) => 1 - 0.24 * Math.min(1, Math.max(0, (-9 - y) / 8))));
  const face = createFace(id, { ...s, brow: s.face?.brow });
  // 口のまわり（鼻先と、そのすぐ外側）には毛を植えない
  const clear = (...p) => !s.muzzle || Math.hypot(...p.map((v, i) => (v - s.muzzle[1][i]) / (s.muzzle[0][i] * 1.3))) > 1;
  const head = joint(body, [0, HEAD_Y, 0], chin([face.head, ...face.coat, ...(s.head?.coat?.() ?? [])]), [...face.shiny, ...(s.head?.gloss?.() ?? [])], { keep: clear }, s.head?.quills?.());
  head.scale.set(...SQUASH);
  const worn = extra.length ? joint(head, [0, 0, 0], null, extra) : null; // アクセサリー。落としている間は隠す
  const twin = (name) => [bones[`${name}R`], bones[`${name}L`]];
  const [legs, arms, hands, feet] = ['leg', 'arm', 'hand', 'foot'].map(twin);
  const chain = made.list.filter((b) => b.name.startsWith('tail')).map((b) => bones[b.name]);
  const urchin = s.urchin && joint(pose, [0, 27, 0], null, null, null, burr());
  if (urchin) urchin.visible = false;
  const ears = s.ears ? [1, -1].map((k) => joint(head, [k * s.ears.at[0], s.ears.at[1], s.ears.at[2]], s.ears.coat(k), s.ears.gloss?.(k), { comb: furry?.ears })) : [];
  const cape = s.cape && joint(body, s.cape.at, null, s.cape.gloss());

  // 表情：目・眉・口の部品をひとそろいずつ先に作っておき、見せる物だけを替える
  const faces = {};
  for (const m of MOODS) {
    if (m === 'angry' && !s.lens) continue; // 怒るのはホー先生だけ
    const { coat: skinned, shiny } = face.mood(m);
    faces[m] = new THREE.Group();
    for (const [parts, material] of [[skinned, skin], [shiny, shine]]) {
      if (!parts.length) continue;
      const o = new THREE.Mesh(merge(parts), material);
      o.receiveShadow = true;
      faces[m].add(o);
    }
    if (m === 'foul') { // 額に落ちる影。ふだんのゆるさとの落差を付ける
      const o = new THREE.Mesh(gloomPatch(face.S), new THREE.MeshBasicMaterial({ map: gloomTexture(), transparent: true, depthWrite: false }));
      faces[m].add(o);
    }
    faces[m].visible = false;
    head.add(faces[m]);
  }
  faces.angry ??= faces.foul;
  let mood = null;
  const setMood = (next) => {
    if (next === mood) return;
    if (mood) faces[mood].visible = false;
    mood = next;
    faces[mood].visible = true;
  };
  setMood('normal');

  // ホー先生の眼鏡のレンズは視界と同じ色で光る
  const both = (make) => [1, -1].flatMap(make);
  let setLens;
  if (s.lens) {
    // 透けたガラス。奥の黒い目が見えるように、色はうっすら付ける
    const lensMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, emissiveIntensity: 0.6, transparent: true, depthWrite: false });
    const glass = new THREE.Mesh(merge(both((k) => [ball('#ffffff', [7, 7, 1.6], [k * 7.8, -1.6, 17.8], [0, k * 16, 0], 20)])), lensMat);
    glass.renderOrder = 1;
    head.add(glass);
    setLens = (hot) => {
      lensMat.color.set(hot ? '#ff6a55' : '#fff0a0');
      lensMat.emissive.set(hot ? '#ff2a14' : '#ffd21a');
      lensMat.opacity = hot ? 0.5 : 0.12;
    };
    setLens(false);
  }

  const glove = joint(body, [0, 19, 8], null, [
    ...Array.from({ length: 6 }, (_, i) => ring('#aab2c4', 3.4, 0.9, [0, 0, 4 + i * 4.5])),
    tube('#ffffff', 7, 7, 6, [0, 0, 32], [90, 0, 0]), ball('#ea2f3e', [9.5, 9, 10.5], [0, 0, 42]), ball('#ea2f3e', [4, 4, 5], [7, 3, 39]),
  ]);
  glove.visible = false;
  const horns = joint(head, [0, 13, 0], null, [1, -1].map((k) => cone('#ff3b46', 3.6, 11, [k * 11, 4, 3], [8, 0, -k * 24])));
  horns.visible = false;

  const stars = new THREE.Group();
  const starMat = new THREE.MeshStandardMaterial({ color: '#ffe04a', emissive: '#ffb400', emissiveIntensity: 0.55, roughness: 0.35 });
  for (let i = 0; i < 4; i++) stars.add(new THREE.Mesh(starGeometry(5.4), starMat));
  root.add(stars);

  return { id, root, pose, body, head, legs, arms, hands, feet, hips: bones.hips, chest: bones.chest, ears, tail: chain[0] ?? null, chain, cape, urchin, fringe, build: s.build ?? [1, 1, 1], limb: 1, worn, spin: 0, setMood, get mood() { return mood; }, glove, horns, stars, earSpread: s.ears?.spread ?? 0, wings: Boolean(s.figure.wing), setLens, yaw: 0, stride: 0, speed: 0, lag: 0, t: Math.random() * 9, last: null };
}
