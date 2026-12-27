// キャラクターを基本形状で組み立てる。原点は足元、正面は +Z、1単位 = ロジックの1px。
// fuzz は毛足のある部品、gloss はつやのある部品（目・鼻・小物）。
import * as THREE from 'three';
import { gloss } from './materials.js';
import { ball, box, cone, dome, merge, pill, ring, starGeometry, tube } from './shapes.js';
import { fuzzMesh } from './stageMesh.js';

const INK = '#241c2e';

// 頭の中心は (0,0,0)、胴の中心も (0,0,0) として部品を並べる
const LOOKS = {
  pyoko: {
    body: '#fbf6f0', belly: '#ffffff', paw: '#f6e9e6', foot: '#f3e3e1',
    head: { fuzz: () => [ball('#f8ecea', [8, 6, 5], [0, -4.5, 13.5])], gloss: () => [ball('#ef8aa0', [2.4, 1.8, 1.8], [0, -1.8, 18.6]), ball('#ffb9c4', [3.4, 2, 1.2], [12, -5, 12.2], [0, 42, 0]), ball('#ffb9c4', [3.4, 2, 1.2], [-12, -5, 12.2], [0, -42, 0])] },
    ears: {
      at: [6.5, 13, -1],
      fuzz: () => [pill('#fbf6f0', 4.4, 20, [0, 13, 0], undefined, [1, 1, 0.62])],
      gloss: () => [pill('#f5a3b4', 2.3, 16, [0, 13, 3.4], undefined, [1, 1, 0.5])],
      spread: 0.16,
    },
    torso: {
      gloss: () => [ring('#dc3440', 13, 5, [0, 9.5, 1.2], [84, 0, 0], [1, 1, 0.85]), ball('#c22a37', [5.4, 5, 4.6], [-10, 8, 11.5])],
    },
    tail: { at: [0, 13, -13], fuzz: () => [ball('#ffffff', [6.5, 6.5, 6.5], [0, 0, 0])] },
    cape: { at: [-8, 28, -11], gloss: () => [box('#dc3440', [8, 2.4, 22], [0, 0, -11], undefined, 1.1), box('#b82734', [8.2, 2.6, 4], [0, 0, -19], undefined, 1.1)] },
  },
  dogu: {
    body: '#94603d', belly: '#c89a6c', paw: '#94603d', foot: '#e9b192',
    head: {
      fuzz: () => [ball('#a9744d', [9, 7, 7], [0, -4, 13])],
      gloss: () => [
        ball('#f2a48f', [4.4, 3.6, 3.6], [0, -1.6, 20.4]),
        box('#ffffff', [3.4, 5, 1.8], [-1.9, -9.8, 17.6], undefined, 0.6), box('#ffffff', [3.4, 5, 1.8], [1.9, -9.8, 17.6], undefined, 0.6),
        // ヘルメットとランプ
        dome('#f6b92e', 12.4, [0, 10.6, 1], [6, 0, 0], [1, 0.9, 1]), ring('#dc9a16', 12.6, 1.6, [0, 10.8, 1], [96, 0, 0]),
        tube('#5b5568', 4, 4.6, 5, [0, 15, 12.4], [74, 0, 0]), ball('#fffbd6', [3.6, 3.6, 2], [0, 15.8, 15], [-16, 0, 0]),
      ],
    },
    // 掘るための平たい手
    hand: { gloss: () => [ball('#f0b89a', [8, 9, 3.4], [0, -14, 1]), ...[-5, -1.7, 1.7, 5].map((x) => pill('#fff2e4', 1.5, 3.4, [x, -22, 1.4], undefined, [1, 1, 0.8]))] },
    tail: { at: [0, 11, -13], fuzz: () => [pill('#c98a6d', 2.4, 6, [0, 0, -3], [70, 0, 0])] },
  },
  tanukeru: {
    body: '#d29a3e', belly: '#fff6e2', paw: '#6f4a26', foot: '#6f4a26',
    head: {
      fuzz: () => [
        ball('#fff3da', [8.5, 6, 6], [0, -5, 12.8]), ball('#6f4a26', [6.4, 5.4, 4], [8.4, 0.4, 12.4], [0, 34, -24]), ball('#6f4a26', [6.4, 5.4, 4], [-8.4, 0.4, 12.4], [0, -34, 24]),
      ],
      gloss: () => [
        ball(INK, [2.8, 2.2, 2.2], [0, -2, 18.8]),
        // 頭の葉っぱ
        ball('#4fb348', [8.6, 1.6, 13], [0, 17.6, 1], [-14, 24, 0]), pill('#2f8038', 0.9, 20, [0, 19, 1], [76, 24, 0]), pill('#2f8038', 1.2, 6, [-5.6, 17, -13], [60, 24, 0]),
      ],
    },
    ears: { at: [12, 11, -1], fuzz: () => [ball('#6f4a26', [5.6, 6, 3.6], [0, 1, 0]), ball('#d29a3e', [3.4, 3.8, 2], [0, 0.6, 2.8])], spread: 0.35 },
    eyeWhite: true,
    tail: { at: [0, 13, -12], fuzz: () => [ball('#d29a3e', [7.4, 7.4, 8], [0, 1, -5]), ball('#6f4a26', [9.6, 9.6, 5], [0, 5, -12], [-24, 0, 0]), ball('#d29a3e', [10, 10, 5.4], [0, 8, -17], [-30, 0, 0]), ball('#6f4a26', [8, 8, 6], [0, 11.5, -22], [-35, 0, 0])] },
  },
  hariki: {
    body: '#f3dfb6', belly: '#fff3d6', paw: '#e2b885', foot: '#cf9d68',
    head: {
      fuzz: () => [ball('#f8e8c6', [7.4, 6, 8], [0, -4, 13.5])],
      gloss: () => [ball(INK, [3.2, 2.8, 2.8], [0, -2.4, 21.6]), ...spines([0, 1, -3], 17.5, 13, 74, (n) => n.z < 0.38 - Math.max(0, n.y) * 0.25 && n.y > -0.55)],
    },
    torso: { gloss: () => spines([0, 0, -2], 12.4, 11, 40, (n) => n.z < 0.02) },
    ears: { at: [13, 9.5, 7], fuzz: () => [ball('#e2b885', [4.4, 4.6, 2.6], [0, 0, 0])], spread: 0.4 },
    brow: true,
  },
  puko: {
    body: '#3a3547', belly: '#5a5468', paw: '#2b2735', foot: '#2b2735',
    head: {
      fuzz: () => [ball('#e9e2f2', [6.6, 5, 5.4], [0, -5, 13.4]), ball('#ffffff', [4, 15, 15.6], [0, 2.6, 0.4])],
      gloss: () => [ball(INK, [2.6, 2, 2], [0, -2.6, 18.8])],
    },
    torso: { fuzz: () => [ball('#ffffff', [4.6, 13.4, 6], [0, 1.4, -7.6])] },
    ears: { at: [12, 11, 0], fuzz: () => [ball('#3a3547', [4.8, 5, 3.4], [0, 1, 0])], spread: 0.3 },
    eyeWhite: true,
    // 大きなふさふさのしっぽ。白い筋が背中から先まで通る
    tail: {
      at: [0, 12, -12],
      fuzz: () => [
        ...[[6, 0, -4], [9, 9, -9], [11.5, 21, -11], [12.5, 33, -9], [10, 43, -3]].map(([r, y, z]) => ball('#3a3547', [r, r, r * 0.86], [0, y, z])),
        ...[[2.6, 3, -8], [3.6, 12, -16.2], [4.6, 24, -19.4], [5, 35, -18], [5, 46, -9]].map(([r, y, z]) => ball('#ffffff', [r, 7.6, 4], [0, y, z])),
      ],
    },
  },
  kuroe: {
    body: '#262a40', belly: '#3b4263', paw: '#262a40', foot: '#f4b52e', fuzz: 1.1,
    head: {
      fuzz: () => [pill('#262a40', 2.4, 9, [0, 19, -2], [-24, 0, 0]), pill('#353b59', 2, 7, [3.6, 17.6, -4], [-34, 0, -22]), pill('#353b59', 2, 7, [-3.6, 17.6, -4], [-34, 0, 22])],
      gloss: () => [cone('#ffc431', 5.6, 17, [0, -2.6, 21.4], [94, 0, 0], [1, 1, 0.78]), cone('#e39a1b', 4.4, 11, [0, -5.6, 18.6], [100, 0, 0], [1, 1, 0.5])],
    },
    // 白い襟羽
    torso: { gloss: () => [ring('#ffffff', 11.6, 2.8, [0, 10, 1], [84, 0, 0]), ...[-26, 0, 26].map((r) => ball('#ffffff', [3.6, 4, 2], [r * 0.24, 4.6, 12.8 - Math.abs(r) * 0.05], [-10, r, 0]))] },
    eyeWhite: true,
    wing: { fuzz: () => [ball('#262a40', [3.6, 12, 8], [0, -8, -1], [10, 0, 0]), ball('#3f4668', [2.8, 8, 4], [0.6, -14, -5], [24, 0, 0])] },
    tail: { at: [0, 11, -11], gloss: () => [-22, 0, 22].map((r) => ball(r ? '#262a40' : '#3b4263', [4.2, 1.8, 13], [r * 0.24, 2, -10], [16, -r, 0])) },
  },
  hoo: {
    body: '#33775a', belly: '#dbe8cc', paw: '#33775a', foot: '#f0ac2c',
    head: {
      fuzz: () => [
        ball('#8fbf9d', [8, 8.4, 3], [7.4, 1.4, 12.4], [0, 24, 0]), ball('#8fbf9d', [8, 8.4, 3], [-7.4, 1.4, 12.4], [0, -24, 0]),
        cone('#33775a', 5.4, 15, [12.4, 17, -1], [0, 0, -26]), cone('#33775a', 5.4, 15, [-12.4, 17, -1], [0, 0, 26]),
      ],
      gloss: () => [
        cone('#f0ac2c', 3.8, 9, [0, -5, 19], [140, 0, 0]),
        ring('#e8c35a', 7.4, 1.4, [7.8, 1.8, 19], [0, 16, 0]), ring('#e8c35a', 7.4, 1.4, [-7.8, 1.8, 19], [0, -16, 0]), pill('#e8c35a', 1, 3, [0, 3, 20.2], [0, 0, 90]),
      ],
    },
    torso: { fuzz: () => [-5, 0, 5].flatMap((x) => [4, -2].map((y) => ball('#9dbf98', [1.8, 1.4, 2], [x, y, 13.2 - Math.abs(x) * 0.3], undefined, 8))) },
    wing: { fuzz: () => [ball('#286049', [3.8, 11.5, 8], [0, -7, -1], [8, 0, 0])] },
    tail: { at: [0, 9, -11], fuzz: () => [ball('#286049', [6.4, 2.4, 8], [0, 0, -4], [22, 0, 0])] },
    lens: true,
  },
};

// 中心 c・半径 r の球の表面に、外向きの針を均等に並べる
function spines(c, r, length, count, keep) {
  const out = [];
  const up = new THREE.Vector3(0, 1, 0);
  const n = new THREE.Vector3();
  const e = new THREE.Euler();
  for (let i = 0; i < count * 2; i++) {
    const y = 1 - (i + 0.5) / count;
    const a = i * 2.39996;
    const q = Math.sqrt(Math.max(0, 1 - y * y));
    n.set(Math.cos(a) * q, y, Math.sin(a) * q);
    if (!keep(n)) continue;
    const dir = n.clone().add(new THREE.Vector3(0, 0, -0.35)).normalize(); // 後ろへ流す
    e.setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir));
    const deg = [e.x, e.y, e.z].map((v) => (v * 180) / Math.PI);
    const at = [c[0] + n.x * r, c[1] + n.y * r, c[2] + n.z * r].map((v, k) => v + dir.getComponent(k) * length * 0.32);
    out.push(cone(i % 3 ? '#6b452c' : '#8c6040', 3.5, length, at, deg, undefined, 7));
  }
  return out;
}

const HEAD_Y = 41;

export function createCharacter(id, quality) {
  const s = LOOKS[id];
  const root = new THREE.Group(); // 位置と向き
  const pose = new THREE.Group(); // 転倒などの姿勢
  const body = new THREE.Group(); // 弾み・傾き
  root.add(pose);
  pose.add(body);
  const shine = gloss();
  const joint = (parent, at, fuzz, shiny) => {
    const g = new THREE.Group();
    g.position.set(...at);
    if (fuzz?.length) g.add(fuzzMesh(merge(fuzz), { length: s.fuzz ?? 2 }, quality));
    if (shiny?.length) {
      const m = new THREE.Mesh(merge(shiny), shine);
      m.castShadow = true;
      g.add(m);
    }
    parent.add(g);
    return g;
  };

  joint(body, [0, 18, 0], [ball(s.body, [13.5, 14, 12.5]), ball(s.belly, [9.6, 11, 9], [0, -1, 4.6]), ...(s.torso?.fuzz?.() ?? [])], s.torso?.gloss?.());
  const head = joint(body, [0, HEAD_Y, 0], [ball(s.body, [18, 16.4, 16.4], [0, 0, 0], undefined, 28), ...(s.head?.fuzz?.() ?? [])], s.head?.gloss?.());
  const foot = () => [ball(s.foot, [6, 4.8, 8.4], [0, -3.4, 2.4])];
  const legs = [1, -1].map((k) => joint(body, [k * 6.6, 8, 0], foot()));
  const arm = () => [pill(s.body, 4.6, 8, [0, -5.5, 0]), ball(s.paw, [5, 4.8, 5], [0, -11.5, 0.6])];
  const arms = [1, -1].map((k) => (s.wing
    ? joint(body, [k * 13, 27, 0], s.wing.fuzz())
    : joint(body, [k * 12, 26, 1], arm(), s.hand?.gloss())));
  const ears = s.ears ? [1, -1].map((k) => joint(head, [k * s.ears.at[0], s.ears.at[1], s.ears.at[2]], s.ears.fuzz(), s.ears.gloss?.())) : [];
  const tail = s.tail && joint(body, s.tail.at, s.tail.fuzz?.(), s.tail.gloss?.());
  const cape = s.cape && joint(body, s.cape.at, null, s.cape.gloss());

  // 暗い色の顔には白目を敷いて、小さく映っても表情が読めるようにする
  const both = (make) => [1, -1].flatMap(make);
  const white = (k, h) => (s.eyeWhite ? [ball('#ffffff', [5.2, h, 2.4], [k * 7.2, 2.4, 14.4], [0, k * 24, 0], 16)] : []);
  const ex = s.eyeWhite && id !== 'tanukeru' ? '#ffffff' : INK;
  const lid = s.eyeWhite ? s.body : INK;
  const faces = {
    normal: both((k) => [
      ...white(k, 6.4),
      ball(INK, s.eyeWhite ? [3.1, 4.4, 2] : [3.5, 4.8, 2.4], [k * 7, 2.2, s.eyeWhite ? 16 : 14.9], [0, k * 24, 0], 14),
      ball('#ffffff', [1.3, 1.5, 0.8], [k * 7 + 1.2, 4.2, s.eyeWhite ? 17.8 : 17.1], undefined, 8),
      ...(s.brow ? [box('#6b452c', [8, 2, 2], [k * 7, 8.6, 14.6], [0, k * 24, k * 18], 0.9)] : []),
    ]),
    // 悪だくみ顔：半目＋ニヤリ
    foul: both((k) => [
      ...white(k, 4),
      ball(INK, [3.9, 2.4, 2.4], [k * 7.2, 1.2, s.eyeWhite ? 15.8 : 15.1], [0, k * 24, 0], 14),
      box(lid, [11, s.eyeWhite ? 4 : 2.2, 2.6], [k * 7.2, s.eyeWhite ? 5.4 : 3.9, 15.9], [0, k * 24, k * 12], 1),
    ]).concat(s.wing ? [] : ring(ex, 5, 0.9, [3, -5.4, 18.4], [0, 8, 200], undefined, 2.5)),
    dizzy: both((k) => [45, -45].map((r) => box(ex, [9.4, 2.4, 2], [k * 7.2, 2.2, 16.4], [0, k * 24, r], 0.8))),
  };
  if (s.lens) for (const k in faces) faces[k] = both((q) => [ball(INK, [2.6, 3.2, 1.4], [q * 7.6, 1.8, 20.4], [0, q * 16, 0], 12), ball('#ffffff', [1, 1.2, 0.6], [q * 7.6 + 1, 3.2, 21.6], undefined, 8)]);
  const face = Object.fromEntries(Object.entries(faces).map(([k, parts]) => [k, joint(head, [0, 0, 0], null, parts)]));

  // ホー先生の眼鏡のレンズは視界と同じ色で光る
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

  const glove = joint(body, [0, 27, 8], null, [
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

  return { id, root, pose, body, head, legs, arms, ears, tail, cape, face, glove, horns, stars, earSpread: s.ears?.spread ?? 0, wings: Boolean(s.wing), setLens, yaw: 0, stride: 0, speed: 0, lag: 0, t: Math.random() * 9, last: null };
}
