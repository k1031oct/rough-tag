// キャラクターを基本形状で組み立てる。原点は足元、正面は +Z、1単位 = ロジックの1px。
// fuzz は毛足のある部品、gloss はつやのある部品（目・鼻・小物）。
import * as THREE from 'three';
import { gloss } from './materials.js';
import { ball, box, cone, merge, pill, ring, starGeometry, tube } from './shapes.js';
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
};
// 残りのキャラは中間チェックポイント後に作り込む
const DRAFT = { dogu: '#8d5b3a', tanukeru: '#cc9238', hariki: '#5c3a25', puko: '#35323f', kuroe: '#2a3052', hoo: '#2f6b4f' };
for (const [id, body] of Object.entries(DRAFT)) LOOKS[id] = { body, belly: '#f0e4cf', paw: body, foot: body };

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
    if (fuzz?.length) g.add(fuzzMesh(merge(fuzz), {}, quality));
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
  const arms = [1, -1].map((k) => joint(body, [k * 12, 26, 1], arm()));
  const ears = s.ears ? [1, -1].map((k) => joint(head, [k * s.ears.at[0], s.ears.at[1], s.ears.at[2]], s.ears.fuzz(), s.ears.gloss?.())) : [];
  const tail = s.tail && joint(body, s.tail.at, s.tail.fuzz(), s.tail.gloss?.());
  const cape = s.cape && joint(body, s.cape.at, null, s.cape.gloss());

  const eye = (k, parts) => parts.map((p) => p(k));
  const faces = {
    normal: [1, -1].flatMap((k) => eye(k, [(q) => ball(INK, [3.5, 4.8, 2.4], [q * 7.2, 2.4, 14.9], [0, q * 24, 0], 14), (q) => ball('#ffffff', [1.3, 1.5, 0.8], [q * 7.2 + 1.2, 4.4, 17.1], undefined, 8)])),
    // 半目＋ニヤリ
    foul: [1, -1].flatMap((k) => eye(k, [(q) => ball(INK, [3.9, 2.4, 2.4], [q * 7.2, 1.2, 15.1], [0, q * 24, 0], 14), (q) => box(INK, [9.4, 2.2, 2.2], [q * 7.2, 3.9, 15.6], [0, q * 24, q * 12], 0.9)])).concat(ring(INK, 5, 0.9, [2.4, -5.6, 17.4], [0, 8, 200], undefined, 2.5)),
    dizzy: [1, -1].flatMap((k) => [45, -45].map((r) => box(INK, [9.4, 2.2, 2], [k * 7.2, 2.2, 16], [0, k * 24, r], 0.8))),
  };
  const face = Object.fromEntries(Object.entries(faces).map(([k, parts]) => [k, joint(head, [0, 0, 0], null, parts)]));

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

  return { id, root, pose, body, head, legs, arms, ears, tail, cape, face, glove, horns, stars, earSpread: s.ears?.spread ?? 0, wings: false, yaw: 0, stride: 0, speed: 0, lag: 0, t: Math.random() * 9, last: null };
}
