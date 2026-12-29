// メニューの「場所」。ショップは校庭の売店、シーズンは廊下の掲示板、カスタマイズとキャラ選びは更衣室。
// どれも、キャラの足元を原点、正面を +Z とした小さなセット。初めて開くときに作り、あとは出し入れするだけ。
import * as THREE from 'three';
import { CHARACTER_IDS } from '../logic/characters.js';
import { PERSONA } from './persona.js';
import { gloss, matte } from './materials.js';
import { ball, box, merge, pill, ring, starGeometry, tube } from './shapes.js';
import { solid } from './scenery.js';
import { T } from './strings.js';

const INK = '#2b2233';
const FONT = "'Trebuchet MS','Hiragino Maru Gothic ProN','BIZ UDPGothic','Yu Gothic UI',Meiryo,sans-serif";

// 画面ごとの場所。inside: 屋内（校庭と空を消す）
export const PLACES = { stall: { inside: false }, board: { inside: true }, locker: { inside: true } };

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

const BUILD = {
  // 校庭の売店：しま模様のひさし、カウンター、パンと牛乳
  stall(g) {
    const p = [];
    const shiny = [];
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
    g.add(solid(merge(p), matte()), solid(merge(shiny), gloss()));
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
    g.add(solid(merge(p), matte()), solid(merge(shiny), gloss()));
    hang(g, T.signs.board, 42, [-38, 100, -40], '#2f6b4f');
  },
  // 更衣室：6体のロッカー。扉の帯は、それぞれのキャラの色
  locker(g) {
    const p = [];
    const shiny = [];
    room(p, { floor: '#a9cbd6', line: '#8db4c2', wall: '#e8eef2', low: '#6f9fb4', trim: '#4b7a91' });
    for (let z = -60; z < 260; z += 40) p.push(box('#8db4c2', [1500, 0.5, 1], [0, 0, z]));
    const W = 33;
    CHARACTER_IDS.forEach((id, i) => {
      const x = (i - 2.5) * (W + 1);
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
    g.add(solid(merge(p), matte()), solid(merge(shiny), gloss()));
    hang(g, T.signs.locker, 42, [-38, 100, -36], '#d8343f');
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
