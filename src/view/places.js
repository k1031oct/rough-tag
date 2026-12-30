// メニューの「場所」。ショップは校庭の売店、シーズンは廊下の掲示板、カスタマイズとキャラ選びは更衣室。
// どれも、キャラの足元を原点、正面を +Z とした小さなセット。初めて開くときに作り、あとは出し入れするだけ。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CHARACTER_IDS } from '../logic/characters.js';
import { PERSONA } from './persona.js';
import { gloss, matte } from './materials.js';
import { ball, box, merge, pill, ring, starGeometry, tube } from './shapes.js';
import { solid } from './scenery.js';
import { T } from './strings.js';

const INK = '#2b2233';
const FONT = "'Trebuchet MS','Hiragino Maru Gothic ProN','BIZ UDPGothic','Yu Gothic UI',Meiryo,sans-serif";

// 画面ごとの場所。inside: 屋内（校庭と空を消す） / lift: キャラの立つ高さ
export const PLACES = { stall: { inside: false }, board: { inside: true }, locker: { inside: true }, podium: { inside: false, lift: 20 } };

// 上から下げた看板。その場所の名前を書く。キャラの頭に重ならないよう、左右どちらかに寄せて使う
function hang(g, text, w, [x, y, z], back) {
  const h = 19;
  const cv = document.createElement('canvas');
  [cv.width, cv.height] = [w * 8, h * 8];
  const c = cv.getContext('2d');
  c.fillStyle = back;
  c.fillRect(0, 0, cv.width, cv.height);
  c.fillStyle = '#ffffff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  let size = h * 6;
  do c.font = `900 ${size}px ${FONT}`; while (c.measureText(text).width > cv.width * 0.88 && (size *= 0.92));
  c.fillText(text, cv.width / 2, cv.height * 0.54);
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: 0.8 }));
  plate.position.set(x, y, z + 1.6);
  g.add(plate, solid(merge([box('#fff6e4', [w + 4, h + 4, 3], [x, y, z], undefined, 1), ...[-1, 1].map((k) => box('#4b5872', [1.4, 60, 1.4], [x + k * w * 0.36, y + h / 2 + 30, z]))]), matte()));
}

// 屋内の床・壁・腰板。wide は、横長の画面でも端が見えない広さ
function room(p, { floor, line, wall, low, trim, tile = 40 }) {
  const wide = 1500;
  p.push(box(floor, [wide, 4, 700], [0, -2.2, 160]), box(wall, [wide, 360, 8], [0, 180, -84]), box(low, [wide, 46, 3], [0, 23, -79]), box(trim, [wide, 4, 5], [0, 47, -78.5]), box(trim, [wide, 6, 5], [0, 3, -78]));
  for (let x = -720; x <= 720; x += tile) p.push(box(line, [1, 0.5, 700], [x, 0, 160]));
}

// 陰と光の板：片側へ向かって薄れる色を、壁や床に重ねる
function fade(g, color, alpha, [w, h], at, rot = [0, 0, 0]) {
  const cv = document.createElement('canvas');
  [cv.width, cv.height] = [4, 64];
  const c = cv.getContext('2d');
  const k = c.createLinearGradient(0, 0, 0, 64);
  k.addColorStop(0, `rgba(${color},0)`);
  k.addColorStop(0.55, `rgba(${color},${alpha * 0.3})`);
  k.addColorStop(1, `rgba(${color},${alpha})`);
  c.fillStyle = k;
  c.fillRect(0, 0, 4, 64);
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  m.position.set(...at);
  m.rotation.set(...rot);
  g.add(m);
}
// 窓から差す光：斜めの格子を、床と壁に重ねる
function sunbeam(g, at, rot, scale = 1) {
  const s = [];
  for (const [x, y] of [[-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1]]) {
    const q = new THREE.PlaneGeometry(21 * scale, 30 * scale).translate(x * 24 * scale, y * 17 * scale, 0);
    s.push(q.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0.45, 0, 0, 0)));
  }
  const m = new THREE.Mesh(mergeGeometries(s), new THREE.MeshBasicMaterial({ color: '#fff0c4', transparent: true, opacity: 0.13, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.position.set(...at);
  m.rotation.set(...rot);
  g.add(m);
}
// 屋内の空気：壁の上と、壁と床の境目を暗くする
function mood(g, color, back = -77) {
  fade(g, color, 0.5, [1500, 150], [0, 118, back]); // 壁の下半分
  fade(g, color, 0.42, [1500, 70], [0, 0.6, back + 35], [Math.PI / 2, Math.PI, 0]);
}

const BUILD = {
  // 結果画面の表彰台。どのステージの上にも置ける
  podium(g) {
    const [p, shiny] = [[], []];
    p.push(box('#d8343f', [92, 16, 62], [0, 8, 0], undefined, 2), box('#fff6e4', [98, 4, 68], [0, 18, 0], undefined, 1.5), box('#a3202c', [112, 5, 80], [0, 2.5, 0], undefined, 1.5));
    for (const k of [-1, 1]) {
      p.push(tube('#fff6e4', 2, 2.6, 66, [k * 74, 33, -20], undefined, undefined, 10));
      shiny.push(ball('#ffd04a', [4.4, 4.4, 4.4], [k * 74, 68, -20], undefined, 12));
      for (let i = 0; i < 3; i++) p.push(ball(['#ef5b50', '#ffd04a', '#4f9be6'][(i + k + 1) % 3], [10, 12, 10], [k * (74 + (i - 1) * 9), 82 + (i === 1 ? 14 : 0), -20 + i * 2], undefined, 16)); // 風船
    }
    shiny.push(paint(starGeometry(7.5, 2).translate(0, 9, 31.6), '#ffd04a'));
    g.add(solid(merge(p), matte()), solid(merge(shiny), gloss()));
  },
  // 校庭の売店：しま模様のひさし、カウンター、パンと牛乳
  stall(g) {
    const p = [];
    const [shiny, bulbs, glass] = [[], [], []];
    const [back, front] = [-92, -46];
    p.push(box('#d99a5c', [168, 96, 4], [0, 48, back]), box('#c07f45', [4, 96, 46], [-82, 48, back + 23]), box('#c07f45', [4, 96, 46], [82, 48, back + 23]));
    p.push(box('#e9b878', [172, 36, 8], [0, 18, front], undefined, 1.5), box('#fff1d6', [180, 5, 18], [0, 38, front + 1], undefined, 1.5));
    for (let i = -4; i <= 4; i++) p.push(box(i % 2 ? '#d8343f' : '#fff6e4', [15, 24, 1.5], [i * 18.6, 18, front + 5], undefined, 0.6));
    for (const x of [-84, 84]) p.push(box('#8f5a38', [6, 104, 6], [x, 52, front + 6], undefined, 1.5));
    for (const y of [58, 80]) p.push(box('#8f5a38', [160, 3, 14], [0, y, back + 9]));
    for (let i = 0; i < 12; i++) { // ひさし
      const color = i % 2 ? '#fff6e4' : '#d8343f';
      const x = -88 + i * 16;
      p.push(box(color, [16, 3, 66], [x, 107, -56], [17, 0, 0]), tube(color, 8, 8, 3, [x, 97.5, -24], [90, 0, 0]), box(color, [16, 9, 3], [x, 101, -24.4]));
    }
    // 棚とカウンターの品物
    for (let i = 0; i < 9; i++) {
      const x = -68 + i * 17;
      shiny.push(tube(['#ff8a3c', '#5fd18a', '#6fb4f0'][i % 3], 4, 4, 11, [x, 87, back + 10]), tube('#ffffff', 2, 2.4, 4, [x, 94, back + 10]));
      p.push(box(['#ffd23f', '#ff9db0', '#a8e0c4', '#c9a4f2'][i % 4], [11, 14, 7], [x, 66.5, back + 10], [0, i * 23, 0], 1));
    }
    for (const [x, z] of [[-70, 0], [-56, 2], [-63, -5]]) p.push(ball('#e2a04e', [8, 5.4, 6], [x, 45, front + z]), ball('#c97f33', [6, 1.6, 2], [x, 49.6, front + z])); // パン
    for (let i = 0; i < 3; i++) { // 牛乳びん
      shiny.push(tube('#ffffff', 3.6, 4, 11, [50 + i * 10, 46, front - (i % 2) * 4]), tube('#ffffff', 2.4, 3.4, 5, [50 + i * 10, 53, front - (i % 2) * 4]), tube('#3f7fd0', 2.8, 2.8, 2, [50 + i * 10, 56, front - (i % 2) * 4]));
    }
    // 手前の木箱と、のぼり
    p.push(box('#c98f5c', [30, 20, 24], [64, 10, -14], [0, -14, 0], 1), box('#8f5a38', [31, 3, 25], [64, 6, -14], [0, -14, 0]), box('#8f5a38', [31, 3, 25], [64, 15, -14], [0, -14, 0]));
    for (let i = 0; i < 7; i++) shiny.push(ball(i % 3 ? '#ff5a45' : '#8fd05a', [5.4, 5.2, 5.4], [54 + (i % 4) * 6.6, 22 + (i > 3) * 4, -19 + (i % 2) * 9]));
    // 板の継ぎ目、豆電球のひも、値札、あめのびん、積んだ箱、黒板
    for (let x = -70; x <= 70; x += 20) p.push(box('#b97b42', [1, 92, 0.6], [x, 48, back + 2.3]));
    for (let y = 8; y < 34; y += 9) p.push(box('#c99358', [172, 0.8, 0.6], [0, y, front + 4.2]));
    for (let i = 0; i < 13; i++) {
      const k = (i + 0.5) / 13;
      const y = 92 - Math.sin(k * Math.PI * 3) ** 2 * 6;
      bulbs.push(ball(['#ffe58a', '#ffb3a0', '#b8ecff'][i % 3], [2.1, 2.7, 2.1], [-84 + k * 168, y - 2.6, -26], undefined, 10));
      p.push(tube('#4b3b46', 0.8, 0.8, 2, [-84 + k * 168, y, -26], undefined, undefined, 6), box('#4b3b46', [13.4, 0.5, 0.5], [-84 + k * 168, y + 1, -26], [0, 0, Math.cos(k * Math.PI * 6) * -14]));
    }
    for (let i = 0; i < 9; i++) p.push(box('#ffffff', [9, 5, 0.6], [-68 + i * 17, 57, back + 17], [-8, 0, (i % 3) * 3 - 3]), box('#d8343f', [5, 1, 0.4], [-68 + i * 17, 57, back + 17.6], [-8, 0, (i % 3) * 3 - 3]));
    for (let i = 0; i < 3; i++) { // あめのびん
      const x = -36 + i * 15;
      for (let k = 0; k < 11; k++) shiny.push(ball(['#ff6b7d', '#ffd23f', '#6fd0a0', '#8fb4ff'][(k + i) % 4], [2, 2, 2], [x + Math.cos(k * 2.4) * 2.8, 42.6 + Math.floor(k / 4) * 3.2, front + 1 + Math.sin(k * 2.4) * 2.8], undefined, 8));
      glass.push(tube('#ffffff', 5.6, 5.6, 13, [x, 47, front + 1], undefined, undefined, 16));
      shiny.push(tube(['#d8343f', '#3f7fd0', '#38b28a'][i], 5, 5, 2.6, [x, 54.6, front + 1], undefined, undefined, 16));
    }
    p.push(box('#d99a5c', [30, 22, 26], [-104, 11, -30], [0, 12, 0], 1.5), box('#e9b878', [25, 18, 22], [-102, 31, -31], [0, -9, 0], 1.5), box('#fff6e4', [26, 5, 0.6], [-104 + 3, 12, -16.6], [0, 12, 0]));
    p.push(box('#8f5a38', [27, 36, 3], [104, 20, -26], [-12, -16, 0], 1), box('#2f5a4a', [23, 31, 1], [103.6, 20.4, -24.2], [-12, -16, 0]));
    for (let i = 0; i < 4; i++) p.push(box(['#ffe14d', '#ffffff', '#ffffff', '#ffb9c6'][i], [i ? 15 - i * 2 : 12, 1.4, 0.5], [103.2, 30 - i * 6, -25.4 + i * 1.3], [-12, -16, 0]));
    g.add(new THREE.Mesh(merge(bulbs), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
    g.add(new THREE.Mesh(merge(glass), gloss({ roughness: 0.05, transparent: true, opacity: 0.28, depthWrite: false })));
    g.add(solid(merge(p), matte()), solid(merge(shiny), gloss()));
    fade(g, '60,24,20', 0.62, [168, 44], [0, 76, back + 2.8]); // ひさしの下の暗がり
    g.children.at(-1).rotation.z = Math.PI;
    hang(g, T.signs.stall, 38, [39, 97, -20], '#d8343f');
  },
  // 廊下の掲示板：コルクの板に、紙とシールの台紙が貼ってある
  board(g) {
    const p = [];
    const shiny = [];
    room(p, { floor: '#d79f63', line: '#b97f47', wall: '#f4e6cb', low: '#8fb98a', trim: '#5f8f63', tile: 34 });
    p.push(box('#8f5a38', [186, 102, 6], [0, 80, -78], undefined, 1.5), box('#c99a63', [176, 92, 3], [0, 80, -74.6]));
    // 貼り紙。中身は線と図形だけの落書き
    const note = (x, y, w, h, color, turn, mark) => {
      const z = -72.4;
      p.push(box(color, [w, h, 0.8], [x, y, z], [0, 0, turn]));
      if (mark === 'lines') for (let i = 0; i < 4; i++) p.push(box('#9a8fa8', [w * (i === 3 ? 0.4 : 0.7), 1.3, 0.6], [x - (i === 3 ? w * 0.15 : 0), y + h * 0.22 - i * h * 0.17, z + 0.6], [0, 0, turn]));
      if (mark === 'sun') p.push(tube('#ff8a3c', w * 0.22, w * 0.22, 0.8, [x, y, z + 0.6], [90, 0, 0]));
      if (mark === 'face') for (const k of [-1, 1]) p.push(tube(INK, 1.8, 1.8, 0.8, [x + k * w * 0.18, y + 2, z + 0.7], [90, 0, 0]), box(INK, [w * 0.3, 1.4, 0.8], [x, y - h * 0.2, z + 0.7]));
      shiny.push(ball(['#d8343f', '#3f7fd0', '#ffd23f'][Math.abs(Math.round(x)) % 3], [2.2, 2.2, 1.8], [x, y + h * 0.42, z + 1.4], undefined, 10));
    };
    note(-66, 98, 34, 42, '#ffffff', 4, 'lines');
    note(-70, 52, 26, 24, '#ffe14d', -6, 'face');
    note(-36, 56, 28, 34, '#ffb9c6', 3, 'sun');
    note(66, 100, 34, 38, '#bfe3ff', -4, 'sun');
    note(70, 57, 30, 32, '#ffffff', 5, 'lines');
    note(38, 54, 26, 24, '#b8f0c4', -3, 'face');
    // シールの台紙：10段階のシールの並び
    p.push(box('#fff6e4', [58, 30, 0.9], [0, 84, -72]));
    for (let i = 0; i < 10; i++) {
      const s = starGeometry(4.2, 1).translate(-21 + (i % 5) * 10.6, 90 - Math.floor(i / 5) * 12, -70.8);
      shiny.push(paint(s, i < 6 ? '#ffc21a' : '#d9cfbd'));
    }
    // 両わき：消火器と、植木鉢
    shiny.push(pill('#d8343f', 7, 20, [100, 18, -62]), tube('#2b2233', 2.6, 2.6, 6, [100, 37, -62]), box('#2b2233', [12, 2.4, 3], [103, 40, -62]));
    p.push(tube('#c9704a', 13, 9, 20, [-78, 10, -48]));
    for (let i = 0; i < 9; i++) p.push(ball(i % 2 ? '#569c49' : '#74bd5c', [5, 15, 3.6], [-78 + Math.cos(i * 0.7) * 8, 32 + (i % 3) * 4, -48 + Math.sin(i * 0.7) * 8], [Math.sin(i * 0.7) * 26, 0, -Math.cos(i * 0.7) * 26], 10));
    // 紙の輪かざり、時計、かさ立て、ベンチ
    for (let i = 0; i < 27; i++) p.push(ring(['#ef5b50', '#ffd04a', '#5fc48a', '#6fa9ea'][i % 4], 3.2, 0.9, [-117 + i * 9, 141 - Math.sin(((i % 9) / 9) * Math.PI) * 9, -73], [i % 2 ? 60 : 0, i % 2 ? 0 : 40, 0]));
    p.push(tube('#5f8f63', 17, 17, 5, [146, 118, -78], [90, 0, 0], undefined, 32), tube('#ffffff', 14.4, 14.4, 5, [146, 118, -77], [90, 0, 0], undefined, 32), box(INK, [1.8, 10, 1], [146, 122, -73.8]), box(INK, [7.6, 1.8, 1], [149.4, 118, -73.8]));
    p.push(box('#c5794a', [70, 4, 20], [-150, 22, -52], undefined, 1.5), box('#4b5872', [4, 20, 15], [-176, 10, -52]), box('#4b5872', [4, 20, 15], [-124, 10, -52]), box('#ffd04a', [20, 15, 11], [-140, 32, -52], [0, 14, 0], 3), ring('#e09a10', 5, 1, [-140, 40, -52], [0, 14, 0]));
    p.push(tube('#7a8aa5', 9, 8, 22, [128, 11, -58], undefined, undefined, 18));
    for (const [k, c] of ['#d8343f', '#3f7fd0', '#ffd23f'].entries()) p.push(tube(c, 2.6, 1, 34, [124 + k * 4, 26, -58 + (k % 2) * 4], [k * 5 - 5, 0, k * -6 + 6], undefined, 10), ring('#8f5a38', 2.4, 0.7, [125 + k * 3 + (k - 1) * 3, 45, -58 + (k % 2) * 4], undefined, undefined, Math.PI));
    note(4, 116, 30, 18, '#ffffff', -2, 'lines');
    note(-6, 48, 24, 18, '#bfe3ff', 4, 'face');
    g.add(solid(merge(p), matte()), solid(merge(shiny), gloss()));
    mood(g, '40,46,24');
    sunbeam(g, [44, 106, -70.6], [0, 0, 0], 1.25);
    sunbeam(g, [62, 0.7, 6], [-Math.PI / 2, 0, 0.35], 1.5);
    hang(g, T.signs.board, 42, [-38, 100, -40], '#2f6b4f');
  },
  // 更衣室：全員のロッカー。扉の帯は、それぞれのキャラの色
  locker(g) {
    const p = [];
    const shiny = [];
    room(p, { floor: '#a9cbd6', line: '#8db4c2', wall: '#e8eef2', low: '#6f9fb4', trim: '#4b7a91' });
    for (let z = -60; z < 260; z += 40) p.push(box('#8db4c2', [1500, 0.5, 1], [0, 0, z]));
    const W = 27;
    CHARACTER_IDS.forEach((id, i) => {
      const x = (i - (CHARACTER_IDS.length - 1) / 2) * (W + 1);
      const open = i === 4;
      const z = -62;
      if (!open) {
        p.push(box('#3f8f9f', [W, 112, 30], [x, 58, z], undefined, 1), box('#57abb9', [W - 4, 104, 2], [x, 58, z + 15.4], undefined, 0.8));
        for (let k = 0; k < 4; k++) p.push(box('#2f7280', [W - 15, 1.8, 1], [x, 101 - k * 4.4, z + 16.6]));
        shiny.push(box('#f0f4f6', [2.6, 11, 3], [x + W / 2 - 6, 60, z + 17.4], undefined, 0.8));
      } else { // 開いたロッカー：中に帽子と上着
        p.push(box('#2f7280', [W, 112, 2], [x, 58, z - 14]), box('#3f8f9f', [2, 112, 30], [x - W / 2 + 1, 58, z]), box('#3f8f9f', [2, 112, 30], [x + W / 2 - 1, 58, z]), box('#3f8f9f', [W, 3, 30], [x, 112.5, z]), box('#3f8f9f', [W, 3, 30], [x, 3, z]), box('#3f8f9f', [W, 2, 28], [x, 86, z]));
        p.push(box('#57abb9', [2, 108, 30], [x + W / 2 + 6, 58, z + 28], [0, 24, 0], 0.8));
        p.push(ball('#ffd23f', [9, 7, 9], [x, 91, z + 2]), box('#ffd23f', [14, 1.6, 9], [x, 88.4, z + 10], undefined, 0.6));
        p.push(box('#d8343f', [22, 34, 9], [x, 58, z + 1], undefined, 3), box('#fff6e4', [22.4, 5, 9.4], [x, 58, z + 1], undefined, 1), tube('#e8eef2', 1, 1, W - 4, [x, 80, z + 1], [0, 0, 90]));
      }
      if (!open) p.push(box(PERSONA[id].color, [W - 4, 11, 1.4], [x, 77, z + 16.6]));
      p.push(box(PERSONA[id].color, [W, 5, 31], [x, 117, z], undefined, 1));
    });
    // 手前のベンチと、たたんだタオル、バケツ
    p.push(box('#d99a5c', [44, 5, 20], [74, 22, -14], [0, -8, 0], 1.5), box('#4b5872', [4, 20, 16], [58, 10, -16], [0, -8, 0]), box('#4b5872', [4, 20, 16], [90, 10, -11], [0, -8, 0]));
    p.push(box('#ffffff', [18, 5, 13], [68, 27, -14], [0, -14, 0], 2), box('#ff9db0', [17, 4, 12], [68, 31.4, -14], [0, -6, 0], 1.8));
    shiny.push(ball('#ff8a3c', [10, 10, 10], [-72, 10, -26]), ring('#2b2233', 10, 0.5, [-72, 10, -26], [0, 30, 0]), ring('#2b2233', 10, 0.5, [-72, 10, -26], [90, 0, 0]));
    // 扉のシール、棚の上の荷物、時計、上ばき、かべの鏡
    for (const [x, y, c] of [[-92, 48, '#ffd23f'], [-20, 44, '#ff9db0'], [12, 62, '#8fd05a'], [86, 50, '#ffffff']]) shiny.push(paint(starGeometry(4, 0.8).translate(x, y, -45), c));
    p.push(box('#c5794a', [26, 15, 18], [-86, 127, -62], [0, 10, 0], 3), box('#ffd04a', [22, 18, 17], [-50, 128.5, -64], [0, -14, 0], 1), ball('#ffffff', [8.4, 8.4, 8.4], [20, 128, -60]), box('#6f9bff', [30, 11, 18], [88, 125, -62], [0, 6, 0], 3));
    p.push(tube('#4b7a91', 16, 16, 5, [146, 122, -78], [90, 0, 0], undefined, 32), tube('#ffffff', 13.4, 13.4, 5, [146, 122, -77], [90, 0, 0], undefined, 32), box(INK, [1.8, 10, 1], [146, 126, -73.8]), box(INK, [7.6, 1.8, 1], [149.4, 122, -73.8]));
    for (const [x, z, r] of [[-52, -30, 20], [-43, -28, 8]]) p.push(ball('#ffffff', [4, 3.4, 7.4], [x, 3.4, z], [0, r, 0], 12), ball('#d8343f', [3.6, 2.4, 3], [x + Math.sin(r / 57) * 4, 3.6, z + 4.4], [0, r, 0], 10));
    p.push(box('#d99a5c', [34, 82, 4], [-134, 62, -76], undefined, 1.5));
    shiny.push(box('#cfe9f4', [28, 76, 2], [-134, 62, -73.6]));
    for (let i = -3; i <= 3; i++) p.push(box('#c3d2db', [2, 170, 2], [i * 190, 135, -79]));
    g.add(solid(merge(p), matte()), solid(merge(shiny), gloss()));
    mood(g, '18,44,66');
    fade(g, '16,40,60', 0.55, [206, 30], [0, 0.8, -32], [Math.PI / 2, Math.PI, 0]); // ロッカーの足元
    sunbeam(g, [30, 0.7, 14], [-Math.PI / 2, 0, 0.35], 1.6);
    hang(g, T.signs.locker, 42, [47, 104, -36], '#d8343f');
  },
};

// 星の形にも頂点の色を付けて、ほかの部品とまとめられるようにする
function paint(geometry, color) {
  const n = geometry.attributes.position.count;
  const c = new THREE.Color(color);
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
  if (!geometry.index) geometry.setIndex([...Array(n).keys()]);
  return geometry;
}

export function createPlaces() {
  const group = new THREE.Group();
  const made = {};
  return {
    group,
    // 出すのは1つだけ。null ならすべてしまう。at: キャラの足元
    show(name, at) {
      if (name && !made[name]) {
        made[name] = new THREE.Group();
        BUILD[name](made[name]);
        group.add(made[name]);
      }
      for (const [k, g] of Object.entries(made)) g.visible = k === name;
      if (name) made[name].position.set(at.x, 0, at.z);
    },
  };
}
