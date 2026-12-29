// キャラクターを基本形状で組み立てる。原点は足元、正面は +Z、1単位 = ロジックの1px。
// coat は模様の付いた体表、gloss はつやのある部品（鼻・小物）。目と口は表情の画像を貼る。
import * as THREE from 'three';
import { coat, fuzz, gloss, horn } from './materials.js';
import { ball, box, cone, dome, merge, pill, quills, ring, shade, starGeometry, tinted, tube, tufts } from './shapes.js';
import { accessoryParts, skinOf } from './cosmetics.js';
import { FACE, MOODS, faceTexture, mouthTexture } from './textures.js';

const INK = '#241c2e';

// 頭の中心は (0,0,0)、胴の中心も (0,0,0) として部品を並べる
// build: 体全体の [幅, 高さ, 奥行き] の倍率。遠目の輪郭を変える（当たり判定は全員同じ）
// soft: 色に混ぜる乳白色の割合（省略時は SOFT）
const LOOKS = {
  pyoko: {
    mark: 'plain', face: { line: INK, calm: 'dot', mouth: 'o' }, muzzle: [[8, 6, 5], [0, -4.5, 13.5]],
    body: '#fbf6f0', belly: '#ffffff', paw: '#f6e9e6', foot: '#f3e3e1',
    head: { coat: () => [ball('#f8ecea', [8, 6, 5], [0, -4.5, 13.5])], gloss: () => [ball('#ef8aa0', [2, 1.4, 1.5], [0, -1.8, 18.4])] },
    build: [0.9, 1.1, 0.92],
    // 長い耳。左耳だけ、途中でぺたんと折れている
    ears: {
      at: [6.5, 13, -1],
      coat: (k) => (k > 0 ? [pill('#fbf6f0', 5, 28, [0, 17, 0], undefined, [1, 1, 0.62])]
        : [pill('#fbf6f0', 5, 13, [0, 9, 0], undefined, [1, 1, 0.62]), pill('#fbf6f0', 4.8, 13, [-6.6, 17, 1.6], [0, 0, 118], [1, 1, 0.62])]),
      gloss: (k) => (k > 0 ? [pill('#f5a3b4', 2.6, 23, [0, 17, 3.4], undefined, [1, 1, 0.5])] : [pill('#f5a3b4', 2.6, 9, [0, 8, 3.4], undefined, [1, 1, 0.5])]),
      spread: 0.16,
    },
    torso: {
      gloss: () => [ring('#dc3440', 13, 5, [0, 9.5, 1.2], [84, 0, 0], [1, 1, 0.85]), ball('#c22a37', [5.4, 5, 4.6], [-10, 8, 11.5])],
    },
    tail: { at: [0, 13, -13], coat: () => [ball('#ffffff', [6.5, 6.5, 6.5], [0, 0, 0])] },
    cape: { at: [-8, 28, -11], gloss: () => [box('#dc3440', [10, 2.6, 32], [0, 0, -16], undefined, 1.2), box('#ffffff', [10.2, 2.8, 3], [0, 0, -24], undefined, 1), box('#dc3440', [7.6, 2.4, 22], [6, 1, -11], [0, -16, 0], 1.1)] },
  },
  dogu: {
    mark: 'plain', face: { line: INK, calm: 'line', mouth: 'flat' }, muzzle: [[9, 7, 7], [0, -4, 13]], build: [1.02, 1.04, 1.03], soft: 0.08,
    body: '#8f5533', belly: '#c89a6c', paw: '#8f5533', foot: '#e9b192',
    head: {
      coat: () => [ball('#a9744d', [9, 7, 7], [0, -4, 13])],
      gloss: () => [
        ball('#f2a48f', [4.4, 3.6, 3.6], [0, -1.6, 20.4]),
        box('#ffffff', [5.4, 3.6, 1.8], [0, -9.4, 17.8], undefined, 0.8),
        // ヘルメットとランプ
        dome('#ffc21f', 14.4, [0, 9.4, 0], [6, 0, 0], [1, 0.98, 1]), ring('#e09a10', 14.8, 1.9, [0, 9.8, 0], [96, 0, 0]),
        tube('#5b5568', 5.2, 6, 6, [0, 14.6, 13], [74, 0, 0]), ball('#fffbd6', [4.9, 4.9, 2.6], [0, 15.6, 16.2], [-16, 0, 0]),
      ],
    },
    // 掘るための平たい手
    hand: { gloss: () => [ball('#f0b89a', [10.6, 11.4, 4], [0, -14.6, 1]), ...[-5.6, 0, 5.6].map((x) => pill('#fff2e4', 2.3, 3.4, [x, -24 + Math.abs(x) * 0.3, 1.6], undefined, [1, 1, 0.8]))] },
    tail: { at: [0, 11, -13], coat: () => [pill('#c98a6d', 2.4, 6, [0, 0, -3], [70, 0, 0])] },
  },
  tanukeru: {
    mark: 'plain', face: { line: INK, white: true, calm: 'lid' }, facePush: 1.15, muzzle: [[8.5, 6, 6], [0, -5, 12.8]], build: [1.17, 1.03, 1.17], soft: 0.08,
    body: '#e0a233', belly: '#fff6e2', paw: '#6f4a26', foot: '#6f4a26',
    head: {
      coat: () => [
        ball('#fff3da', [8.5, 6, 6], [0, -5, 12.8]), ball('#6f4a26', [6.4, 5.4, 4], [8.4, 0.4, 12.4], [0, 34, -24]), ball('#6f4a26', [6.4, 5.4, 4], [-8.4, 0.4, 12.4], [0, -34, 24]),
      ],
      gloss: () => [
        ball(INK, [2.8, 2.2, 2.2], [0, -2, 18.8]),
        // 頭の葉っぱ
        ball('#46b93f', [11.6, 1.8, 17.4], [0, 18, 2], [-14, 24, 0]), pill('#2a8234', 1.1, 28, [0, 19.6, 2], [76, 24, 0]),
      ],
    },
    ears: { at: [12, 11, -1], coat: () => [ball('#6f4a26', [5.6, 6, 3.6], [0, 1, 0]), ball('#e0a233', [3.4, 3.8, 2], [0, 0.6, 2.8])], spread: 0.35 },
    tail: { at: [0, 13, -12], coat: () => [ball('#e0a233', [8.4, 8.4, 8], [0, 1, -5]), ball('#6f4a26', [11.6, 11.6, 6], [0, 6, -13], [-24, 0, 0]), ball('#e0a233', [13, 13, 6.6], [0, 11, -19], [-30, 0, 0]), ball('#6f4a26', [11.4, 11.4, 7], [0, 17, -25], [-35, 0, 0]), ball('#e0a233', [7, 7, 6], [0, 22.5, -29.5], [-40, 0, 0])] },
  },
  hariki: {
    mark: 'plain', face: { line: INK, brow: '#6b452c', calm: 'lid', mouth: 'frown' }, muzzle: [[7.4, 6, 8], [0, -4, 13.5]], build: [1.05, 0.95, 1.06], soft: 0.1, urchin: true,
    body: '#f3dfb6', belly: '#fff3d6', paw: '#e2b885', foot: '#cf9d68',
    head: {
      coat: () => [ball('#f8e8c6', [7.4, 6, 8], [0, -4, 13.5])],
      gloss: () => [ball(INK, [3.2, 2.8, 2.8], [0, -2.4, 21.6]), ...plaster()],
      quills: () => mane(),
    },
    torso: { quills: () => saddle() },
    ears: { at: [13, 9.5, 7], coat: () => [ball('#e2b885', [4.4, 4.6, 2.6], [0, 0, 0])], spread: 0.4 },
  },
  puko: {
    mark: 'plain', face: { line: '#fff', white: true, calm: 'line' }, muzzle: [[6.6, 5, 5.4], [0, -5, 13.4]], build: [0.94, 0.94, 0.94], soft: 0.08,
    body: '#4b3673', belly: '#6d6285', paw: '#352c49', foot: '#352c49',
    head: {
      coat: () => [ball('#e9e2f2', [6.6, 5, 5.4], [0, -5, 13.4]), ball('#ffffff', [4, 15, 15.6], [0, 2.6, 0.4])],
      // 耳もとの花は、本人いわく「においけし」
      gloss: () => [ball(INK, [2.6, 2, 2], [0, -2.6, 18.8]), ...[0, 1, 2, 3, 4].map((i) => ball('#ff9fd0', [3.3, 3.3, 1.6], [13.6 + Math.cos(i * 1.257) * 3.7, 10.6 + Math.sin(i * 1.257) * 3.7, 9], [0, 36, 0], 10)), ball('#ffe04a', [2.3, 2.3, 2], [13.8, 10.6, 9.8], undefined, 10)],
    },
    torso: { coat: () => [ball('#ffffff', [4.6, 13.4, 6], [0, 1.4, -7.6])] },
    ears: { at: [12, 11, 0], coat: () => [ball('#4b3673', [4.8, 5, 3.4], [0, 1, 0])], spread: 0.3 },
    // 大きなふさふさのしっぽ。白い筋が背中から先まで通る
    tail: {
      at: [0, 12, -12],
      coat: () => [
        ...[[6.5, 0, -4], [11, 10, -11], [15, 25, -14], [17, 41, -11], [14, 55, -3], [8, 60, 9]].map(([r, y, z]) => ball('#4b3673', [r, r, r * 0.84], [0, y, z])),
        ...[[2.8, 3, -8], [4.4, 13, -19.6], [6, 28, -25], [6.8, 43, -23.4], [6.6, 58, -12], [5.6, 67, 3]].map(([r, y, z]) => ball('#ffffff', [r, 9.4, 4.6], [0, y, z])),
      ],
    },
  },
  kuroe: {
    base: 'feather', face: { line: '#fff', white: true, beak: true, calm: 'lid' }, build: [0.9, 1.12, 0.94], soft: 0.06,
    body: '#223c78', belly: '#4a5887', paw: '#223c78', foot: '#f4b52e',
    head: {
      coat: () => [pill('#223c78', 3, 17, [0, 22, -5], [-34, 0, 0]), pill('#3d4973', 2.6, 13, [5, 19.6, -8], [-48, 0, -24]), pill('#3d4973', 2.6, 13, [-5, 19.6, -8], [-48, 0, 24])],
      gloss: () => [cone('#ffc431', 5.6, 17, [0, -2.6, 21.4], [94, 0, 0], [1, 1, 0.78]), cone('#e39a1b', 4.4, 11, [0, -5.6, 18.6], [100, 0, 0], [1, 1, 0.5])],
    },
    // 白い襟羽
    torso: { gloss: () => [ring('#ffffff', 12, 3.8, [0, 10, 1], [84, 0, 0]), ...[-26, 0, 26].map((r) => ball('#ffffff', [3.6, 4, 2], [r * 0.24, 4.6, 12.8 - Math.abs(r) * 0.05], [-10, r, 0]))] },
    wing: { coat: () => [ball('#223c78', [3.8, 14, 9], [0, -9, -1], [10, 0, 0]), ...[[-3, -17, 8], [-7, -15, 26], [-10, -11, 44]].map(([z, y, r]) => ball('#4d5c8e', [2.4, 9.4, 3.4], [0.8, y, z], [r, 0, 0]))] },
    tail: { at: [0, 11, -11], gloss: () => [-30, 0, 30].map((r) => ball(r ? '#223c78' : '#4a5887', [5, 1.9, 18], [r * 0.3, 3, -14], [16, -r, 0])) },
  },
  hoo: {
    base: 'feather', face: { line: '#1d4a36', beak: true, eyeX: 7.8, eyeY: -1.8, calm: 'lid' }, facePush: 1.4,
    body: '#33775a', belly: '#dbe8cc', paw: '#33775a', foot: '#f0ac2c',
    head: {
      coat: () => [
        ball('#8fbf9d', [8, 8.4, 3], [7.4, 1.4, 12.4], [0, 24, 0]), ball('#8fbf9d', [8, 8.4, 3], [-7.4, 1.4, 12.4], [0, -24, 0]),
        cone('#33775a', 5.4, 15, [12.4, 17, -1], [0, 0, -26]), cone('#33775a', 5.4, 15, [-12.4, 17, -1], [0, 0, 26]),
      ],
      gloss: () => [
        cone('#f0ac2c', 3.8, 9, [0, -5, 19], [140, 0, 0]),
        ring('#e8c35a', 7.4, 1.4, [7.8, 1.8, 19], [0, 16, 0]), ring('#e8c35a', 7.4, 1.4, [-7.8, 1.8, 19], [0, -16, 0]), pill('#e8c35a', 1, 3, [0, 3, 20.2], [0, 0, 90]),
      ],
    },
    torso: { coat: () => [-5, 0, 5].flatMap((x) => [4, -2].map((y) => ball('#9dbf98', [1.8, 1.4, 2], [x, y, 13.2 - Math.abs(x) * 0.3], undefined, 8))) },
    wing: { coat: () => [ball('#286049', [3.8, 11.5, 8], [0, -7, -1], [8, 0, 0])] },
    tail: { at: [0, 9, -11], coat: () => [ball('#286049', [6.4, 2.4, 8], [0, 0, -4], [22, 0, 0])] },
    lens: true,
  },
};

const TIP = '#ffa24d'; // 長い針の先の色
const plaster = () => [box('#ffe9c4', [9, 3.2, 1.2], [9, -4.6, 15.4], [0, 32, 24], 0.6), box('#ffe9c4', [3.2, 9, 1.2], [9, -4.6, 15.4], [0, 32, 24], 0.6)]; // 頬のばんそうこう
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
  const [size, at] = [[12.9, 13.4, 11.6], [0, 0.4, -1.9]];
  return [pelt(size, at), quills(size, at, 230, (n) => (n.z > -0.12 || n.y < -0.72 ? 0 : 6 + 5 * rise(-n.z, 0.12, 0.6)), { colors: PELT, tip: TIP, thick: 1.5, comb: [0, -0.35, -0.2], wild: 0.16 })];
}
// ハリ玉ロール：全身を包む、まんまるの針の玉
const burr = () => [pelt([23, 23, 23], [0, 0, 0]), quills([22.6, 22.6, 22.6], [0, 0, 0], 330, () => 17, { colors: PELT, tip: TIP, thick: 2.1, wild: 0.16, sag: 0 })];

// 体つき。大きくつぶれた頭が、小さな体にのっている。部品は等身大で組み、頭と体ごとつぶす
const HEAD_Y = 31;
const SQUASH = { head: [1.24, 1.02, 1.12], torso: [1.02, 0.78, 1], limb: 0.8 };
const SOFT = 0.2; // 色に混ぜる乳白色の割合

// 毛の房（shapes.js の tufts）を植えるキャラと、部位ごとの毛の流れ。口元と足先には植えない。針のハリキと、羽のクロエ・ホー先生にはない
// tail が null のしっぽには植えない
const FUZZ_DENSITY = 0.22;
const FUZZ = {
  pyoko: { ears: [0, 0.6, 0], tail: [0, 0, -0.6] },
  dogu: { tail: null },
  tanukeru: { ears: [0, 0.6, 0], tail: [0, 0.6, -0.6] },
  puko: { ears: [0, 0.6, 0], tail: [0, 0.6, -0.3] },
};

// 球の正面に沿う、表情の画像を貼る面
function patch([rx, ry, rz], phi, top, bottom) {
  return new THREE.SphereGeometry(1, 20, 14, Math.PI / 2 - phi, phi * 2, top, bottom - top).scale(rx, ry, rz);
}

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
      const m = new THREE.Mesh(tufts(coated, FUZZ_DENSITY, hair.comb, hair.keep), hairs);
      m.receiveShadow = true; // 影は落とさない（体の影と見分けがつかない）
      g.add(m);
      fringe.push(m);
    }
    parent.add(g);
    return g;
  };

  // 頭の下になる首まわりと、あごの下は、あらかじめ暗く塗っておく
  const neck = (list) => list?.map((g) => shade(g, (x, y) => 1 - 0.34 * Math.min(1, Math.max(0, (y - 2) / 9))));
  const chin = (list) => list.map((g) => shade(g, (x, y) => 1 - 0.24 * Math.min(1, Math.max(0, (-7 - y) / 9))));
  const torso = joint(body, [0, 13, 0], neck([ball(s.body, [13.5, 14, 12.5], [0, 0, 0], undefined, 30), ball(s.belly, [9.6, 11, 9], [0, -1, 4.6]), ...(s.torso?.coat?.() ?? [])]), s.torso?.gloss?.(), {}, s.torso?.quills?.());
  // 口のまわり（鼻先の玉と、そのすぐ外側）には毛を植えない
  const clear = (...p) => !s.muzzle || Math.hypot(...p.map((v, i) => (v - s.muzzle[1][i]) / (s.muzzle[0][i] * 1.3))) > 1;
  const head = joint(body, [0, HEAD_Y, 0], chin([ball(s.body, [18, 16.4, 16.4], [0, 0, 0], undefined, 36), ...(s.head?.coat?.() ?? [])]), s.head?.gloss?.(), { keep: clear }, s.head?.quills?.());
  torso.scale.set(...SQUASH.torso);
  head.scale.set(...SQUASH.head);
  const worn = extra.length ? joint(head, [0, 0, 0], null, extra) : null; // アクセサリー。落としている間は隠す
  const foot = () => [ball(s.foot, [6, 4.8, 8.4], [0, -3.4, 2.4])];
  const legs = [1, -1].map((k) => joint(body, [k * 6.6, 5.4, 0], foot(), null, null));
  const arm = () => [pill(s.body, 4.6, 8, [0, -5.5, 0]), ball(s.paw, [5, 4.8, 5], [0, -11.5, 0.6])];
  const arms = [1, -1].map((k) => (s.wing
    ? joint(body, [k * 14.5, 21, 0], s.wing.coat())
    : joint(body, [k * 12, 19, 2], arm(), s.hand?.gloss())));
  for (const g of [...legs, ...arms]) g.scale.setScalar(SQUASH.limb);
  const urchin = s.urchin && joint(pose, [0, 27, 0], null, null, null, burr());
  if (urchin) urchin.visible = false;
  const ears = s.ears ? [1, -1].map((k) => joint(head, [k * s.ears.at[0], s.ears.at[1], s.ears.at[2]], s.ears.coat(k), s.ears.gloss?.(k), { comb: furry?.ears })) : [];
  const tail = s.tail && joint(body, [s.tail.at[0], s.tail.at[1] * 0.72, s.tail.at[2]], s.tail.coat?.(), s.tail.gloss?.(), furry?.tail === null ? null : { comb: furry?.tail });
  const cape = s.cape && joint(body, [s.cape.at[0], 20, s.cape.at[2]], null, s.cape.gloss());

  // 表情：目と口の画像を差し替える
  const sticker = (geometry, at) => {
    const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.3 }));
    m.position.set(...at);
    head.add(m);
    return m;
  };
  const push = s.facePush ?? 1.03;
  const eyes = sticker(patch([FACE.rx * (1 + (push - 1) * 0.6), FACE.ry * 1.03, FACE.ry * push], FACE.phi, FACE.top, FACE.bottom), [0, 0, 0]);
  const mouth = s.muzzle && sticker(patch(s.muzzle[0].map((r) => r * 1.05), 1.15, 0.75, 2.45), s.muzzle[1]);
  const faces = Object.fromEntries(MOODS.map((m) => [m, null]));
  let mood = null;
  const setMood = (next) => {
    if (next === mood) return;
    mood = next;
    faces[next] ??= [faceTexture(next, s.face), mouthTexture(next, s.face.mouth)];
    eyes.material.map = faces[next][0];
    if (mouth) mouth.material.map = faces[next][1];
  };
  for (const m of MOODS) if (s.lens || m !== 'angry') setMood(m); // 先に描いておき、遊んでいる最中の引っかかりを防ぐ
  setMood('normal');

  // ホー先生の眼鏡のレンズは視界と同じ色で光る
  const both = (make) => [1, -1].flatMap(make);
  let setLens;
  if (s.lens) {
    const lensMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, emissiveIntensity: 0.75 });
    head.add(new THREE.Mesh(merge(both((k) => [ball('#ffffff', [6.8, 6.8, 1.4], [k * 7.8, 1.8, 18.8], [0, k * 16, 0], 20)])), lensMat));
    setLens = (hot) => {
      lensMat.color.set(hot ? '#ff6a55' : '#fff0a0');
      lensMat.emissive.set(hot ? '#ff2a14' : '#ffd21a');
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

  return { id, root, pose, body, head, legs, arms, ears, tail, cape, urchin, fringe, build: s.build ?? [1, 1, 1], limb: SQUASH.limb, worn, spin: 0, setMood, get mood() { return mood; }, glove, horns, stars, earSpread: s.ears?.spread ?? 0, wings: Boolean(s.wing), setLens, yaw: 0, stride: 0, speed: 0, lag: 0, t: Math.random() * 9, last: null };
}
