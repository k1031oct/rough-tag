// ステージの3D表示（障害物と、通り抜けられる場所）。地面と場外の景色は scenery.js。
// ロジックの平面 (x, y) を、そのまま3Dの地面 (x, z) に置く。
// 障害物の足元は当たり判定の矩形と一致させ、tall のものはホー先生の目より高くする。
import * as THREE from 'three';
import { createRng } from '../logic/rng.js';
import { topAt } from '../logic/geometry.js';
import { TERRAIN } from '../logic/config.js';
import { concealed } from '../logic/terrain.js';
import { foliage, gloss, matte, soil } from './materials.js';
import { groundTexture, solid, surroundings } from './scenery.js';
import { ball, box, cone, dome, leafy, merge, ring, tube } from './shapes.js';

// 坂の上面に張る板と、左右のふち
function plank(o, w, d, color, thick, inset = 0) {
  const { axis, from, to } = o.rise;
  const run = axis === 'x' ? w : d;
  const len = Math.hypot(run, to - from);
  const tilt = (Math.atan2(to - from, run) * 180) / Math.PI;
  const y = (from + to) / 2 - thick / 2;
  return axis === 'x'
    ? box(color, [len, thick, d - inset], [0, y, 0], [0, 0, tilt], 1)
    : box(color, [w - inset, thick, len], [0, y, 0], [-tilt, 0, 0], 1);
}
function rails(o, w, d, color, height) {
  const across = o.rise.axis === 'x' ? d : w;
  return [-1, 1].map((s) => {
    const g = plank(o, w, d, color, height, across - 3);
    const shift = s * (across / 2 - 1.5);
    return g.translate(o.rise.axis === 'x' ? 0 : shift, height, o.rise.axis === 'x' ? shift : 0);
  });
}

const BUILD = {
  shed(o, w, d) {
    const wall = [box('#c3cedb', [w, 46, d], [0, 23, 0], undefined, 2)];
    for (let x = -w / 2 + 7; x < w / 2 - 3; x += 9) wall.push(box('#a9b6c8', [2, 42, 1.4], [x, 23, d / 2 + 0.2]));
    wall.push(box('#6f7f99', [38, 34, 2], [0, 17, d / 2 + 0.6], undefined, 0.8), box('#4b5872', [1.5, 32, 1], [0, 17, d / 2 + 2]));
    wall.push(box('#e8edf4', [3, 7, 2], [-5, 17, d / 2 + 2]), box('#e8edf4', [3, 7, 2], [5, 17, d / 2 + 2]));
    const pitch = Math.atan2(16, d / 2 + 3);
    const len = Math.hypot(16, d / 2 + 3) + 2;
    for (const s of [1, -1]) {
      wall.push(box(s > 0 ? '#d9584a' : '#c94c40', [w + 8, 5, len], [0, 53, (s * (d / 2 + 3)) / 2], [(s * pitch * 180) / Math.PI, 0, 0], 1.6));
      for (let x = -w / 2; x <= w / 2; x += 13) {
        wall.push(box('#ee7a68', [2.6, 6.4, len], [x, 53.4, (s * (d / 2 + 3)) / 2], [(s * pitch * 180) / Math.PI, 0, 0], 1));
      }
    }
    wall.push(box('#a83a32', [w + 9, 5, 6], [0, 62, 0], undefined, 2));
    return { matte: wall };
  },
  hedge(o, w, d) {
    // 刈り込んだ形はそのまま、表面にだけ葉を植える
    const leaf = [box('#3f8a3d', [w - 2, 49, d - 2], [0, 24.5, 0], undefined, 8)];
    for (let x = -w / 2 + 9; x < w / 2 - 4; x += 13) for (let z = -d / 2 + 9; z < d / 2 - 4; z += 13) for (const y of [8, 21, 34, 43]) {
      if (y < 40 && Math.abs(x) < w / 2 - 16 && Math.abs(z) < d / 2 - 16) continue;
      leaf.push(leafy('#57a84e', [9.5, 8, 9.5], [x, y, z], 26, 6.5)[1]);
    }
    const flowers = [];
    const rng = createRng(o.x);
    for (let i = 0; i < 14; i++) {
      const at = [(rng() - 0.5) * (w - 12), 50.5, (rng() - 0.5) * (d - 12)];
      flowers.push(ball(i % 3 ? '#ffffff' : '#ff9fb2', [2.6, 1.8, 2.6], at, undefined, 8));
    }
    return { leaf, matte: flowers };
  },
  tree(o, w, d) {
    return {
      matte: [
        box('#c98a5a', [w, 16, d], [0, 8, 0], undefined, 3), box('#6d4a30', [w - 8, 2, d - 8], [0, 16, 0]),
        tube('#8a5c3b', 9, 12, 36, [0, 32, 0]), tube('#8a5c3b', 4, 5, 20, [9, 44, 2], [0, 0, -40]),
      ],
      leaf: [
        ...leafy('#58a94c', [30, 25, 27], [0, 66, 0], 260, 9), ...leafy('#74c25c', [19, 16, 18], [-9, 84, -2], 130, 8),
        ...leafy('#68b855', [18, 15, 17], [16, 76, 4], 120, 8), ...leafy('#4d9b46', [17, 14, 16], [-18, 60, 8], 110, 8),
      ],
    };
  },
  gym(o, w, d) {
    const p = [];
    const xs = [0, 1, 2, 3].map((i) => -w / 2 + 3 + (i * (w - 6)) / 3);
    const zs = [-d / 2 + 3, 0, d / 2 - 3];
    for (const x of xs) for (const z of zs) p.push(tube(z ? '#3b86cf' : '#58a5e4', 2.4, 2.4, 50, [x, 25, z]), ball('#ffd04a', [3.4, 3.4, 3.4], [x, 50, z], undefined, 10));
    for (const y of [26, 48]) {
      for (const z of zs) p.push(tube('#f3b53a', 2, 2, w - 6, [0, y, z], [0, 0, 90]));
      for (const x of xs) p.push(tube('#e8604f', 2, 2, d - 6, [x, y, 0], [90, 0, 0]));
    }
    return { gloss: p };
  },
  // 坂道：断面が三角の土台。o.rise の向きに合わせて高い側が決まる
  ramp(o, w, d) {
    const n = 6;
    const p = [];
    for (let i = 0; i < n; i++) {
      const [x, z] = o.rise.axis === 'x' ? [-w / 2 + (w * (i + 0.5)) / n, 0] : [0, -d / 2 + (d * (i + 0.5)) / n];
      const h = Math.max(1, topAt(o, o.x + w / 2 + x, o.y + d / 2 + z));
      p.push(box('#a87848', o.rise.axis === 'x' ? [w / n, h - 1, d - 3] : [w - 3, h - 1, d / n], [x, (h - 1) / 2, z]));
    }
    p.push(plank(o, w, d, '#d8a468', 3), ...rails(o, w, d, '#f6bd41', 3));
    return { matte: p };
  },
  chute(o, w, d) {
    const p = [plank(o, w, d, '#ff9a4d', 3), ...rails(o, w, d, '#ff6f61', 9)];
    for (const k of [0.25, 0.6]) { // 支柱
      const [x, z] = o.rise.axis === 'x' ? [-w / 2 + w * k, 0] : [0, -d / 2 + d * k];
      const h = topAt(o, o.x + w / 2 + x, o.y + d / 2 + z);
      for (const s of [-1, 1]) p.push(tube('#3b86cf', 2, 2, h, o.rise.axis === 'x' ? [x, h / 2, s * (d / 2 - 3)] : [s * (w / 2 - 3), h / 2, z]));
    }
    return { gloss: p };
  },
  podium(o, w, d) {
    const h = o.top;
    return { matte: [
      box('#e9edf3', [w, h - 4, d], [0, (h - 4) / 2, 0], undefined, 2.5), box('#5fa8e8', [w + 3, 5, d + 3], [0, h - 2.5, 0], undefined, 2),
      ball('#ffd04a', [9, 9, 1.4], [0, h / 2 - 2, d / 2], undefined, 20),
    ] };
  },
  // 回る遊具：丸い籠。回転は createStage の update で付ける
  spinner(o, w) {
    const r = w / 2;
    const p = [tube('#6f7f99', 3.4, 3.4, o.top + 8, [0, (o.top + 8) / 2, 0]), ball('#ffd04a', [5, 5, 5], [0, o.top + 9, 0])];
    ['#ef5b50', '#f6bd41', '#4f9be6', '#5fc48a', '#ef5b50', '#f6bd41', '#4f9be6', '#5fc48a'].forEach((c, i) => {
      const a = (i * Math.PI) / 4;
      p.push(tube(c, 2.2, 2.2, o.top - 6, [Math.cos(a) * (r - 2), o.top / 2 + 1, Math.sin(a) * (r - 2)]));
    });
    for (const y of [5, o.top / 2, o.top - 2]) p.push(ring('#f4f6fa', r - 2, 2.2, [0, y, 0], [90, 0, 0]));
    for (const a of [0, 45, 90, 135]) p.push(tube('#f4f6fa', 1.6, 1.6, w - 4, [0, o.top - 2, 0], [90, a, 0]));
    return { gloss: p };
  },
  tires(o, w, d) {
    const n = Math.round(w / 32);
    const p = [];
    const colors = ['#ef5b50', '#f6bd41', '#4f9be6'];
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w / n) * (i + 0.5);
      const r = w / n / 2 - 5;
      p.push(ring('#3b3645', r, 5, [x, 5, 0], [90, 0, 0], [1, (d / 2) / (r + 5), 1]));
      p.push(ring(colors[i % 3], r, 5, [x, 13.5, 0], [90, 0, 0], [1, (d / 2) / (r + 5), 1]));
    }
    return { gloss: p };
  },
  flowers(o, w, d) {
    const p = [box('#b96f45', [w, 11, d], [0, 5.5, 0], undefined, 2.5), box('#5d3f2b', [w - 7, 2, d - 7], [0, 10.6, 0])];
    const rng = createRng(3);
    for (let x = -w / 2 + 9; x < w / 2 - 5; x += 9) {
      for (const z of [-5, 5]) {
        const [px, pz, h] = [x + rng() * 3, z + rng() * 2, 17 + rng() * 5];
        p.push(tube('#4c9a4a', 0.8, 0.8, h - 10, [px, (h + 10) / 2, pz], undefined, undefined, 5));
        const col = ['#ff7f98', '#ffd84d', '#ffffff', '#c08bff'][Math.floor(rng() * 4)];
        for (let k = 0; k < 5; k++) p.push(ball(col, [2, 1.1, 2], [px + Math.cos(k * 1.257) * 2.3, h, pz + Math.sin(k * 1.257) * 2.3], undefined, 6));
        p.push(ball('#ffb52e', [1.4, 1.4, 1.4], [px, h + 0.6, pz], undefined, 6));
      }
    }
    return { matte: p };
  },

  /* ---- 公園 ---- */

  // 噴水の受け皿。水は animated の側（createJet）で動かす
  fountain(o, w) {
    const r = w / 2;
    const rim = [];
    for (let i = 0; i < 14; i++) rim.push(ball(i % 2 ? '#e6ebf2' : '#cfd8e4', [r * 0.225, 6, 6], [Math.cos((i * Math.PI) / 7) * (r - 5), o.top - 4, Math.sin((i * Math.PI) / 7) * (r - 5)], [0, 90 - (i * 180) / 7, 0], 12));
    return {
      matte: [tube('#d8dfe9', r - 3, r - 1, o.top - 3, [0, (o.top - 3) / 2, 0], undefined, undefined, 36), ...rim],
      gloss: [
        tube('#63bdea', r - 9, r - 9, 2, [0, o.top - 2, 0], undefined, undefined, 36), tube('#eef2f7', 5, 9, 20, [0, o.top + 8, 0]),
        dome('#cfd8e4', 19, [0, o.top + 26, 0], [180, 0, 0], [1, 0.42, 1]), tube('#7fd0f4', 17, 17, 1.4, [0, o.top + 25.6, 0]), ball('#ffd04a', [4.4, 5.4, 4.4], [0, o.top + 28, 0], undefined, 12),
      ],
    };
  },
  bridge(o, w, d) {
    const p = [];
    for (let z = -d / 2 + 5; z < d / 2; z += 10) p.push(box((z / 10) & 1 ? '#c5794a' : '#d38a58', [w, 3, 9], [0, o.top - 1.5, z], undefined, 1));
    for (const x of [-w / 2 + 2, w / 2 - 2]) {
      p.push(box('#8f4a33', [4, o.top - 2, d], [x, (o.top - 2) / 2, 0]), box('#e0503f', [2.6, 2.6, d], [x, o.top + 12, 0], undefined, 1));
      for (let z = -d / 2 + 3; z <= d / 2; z += (d - 6) / 4) p.push(tube('#e0503f', 1.8, 1.8, 14, [x, o.top + 6, z]), ball('#ffd04a', [2.4, 2.4, 2.4], [x, o.top + 15, z], undefined, 8));
    }
    return { matte: p };
  },
  // 登れる木：幹の途中に見張り台があり、その上を葉が包む
  climbtree(o, w, d) {
    const rung = [10, 21, 32].flatMap((y) => [[0, d / 2 - 7, 0], [w / 2 - 7, 0, 90], [0, -d / 2 + 7, 0], [-w / 2 + 7, 0, 90]].map(([x, z, r]) => box('#ffd04a', [15, 3, 3.4], [x, y, z], [0, r, 0], 1)));
    return {
      matte: [
        tube('#8a5c3b', w / 2 - 9, w / 2 - 5, o.top - 4, [0, (o.top - 4) / 2, 0]), ...rung,
        box('#c98a5a', [w, 4, d], [0, o.top - 2, 0], undefined, 1.5), tube('#7a5034', 4, 6, 58, [0, o.top + 28, -d / 2 + 6]),
        ...[-1, 1].map((k) => ball('#ff6b57', [4.4, 4.4, 4.4], [k * 27, o.top + 26, 13], undefined, 10)),
      ],
      leaf: [
        ...leafy('#5db052', [33, 13, 30], [0, o.top + 52, 0], 230, 9), ...leafy('#78c868', [22, 15, 21], [-12, o.top + 62, -4], 130, 8), ...leafy('#68b95a', [19, 13, 18], [15, o.top + 60, 6], 110, 8),
        ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => leafy(i % 2 ? '#7cc764' : '#55a84c', [13, 15, 13], [Math.cos(i * 0.785) * 27, o.top + 30 + (i % 3) * 7, Math.sin(i * 0.785) * 26], 64, 8, 10)),
      ],
    };
  },
  kiosk(o, w, d) {
    const p = [box('#fbe9c9', [w, 44, d], [0, 22, 0], undefined, 2), box('#5a4a66', [w - 22, 20, 2], [0, 27, d / 2 + 0.4], undefined, 1), box('#c98a5a', [w - 14, 4, 9], [0, 16, d / 2 + 4], undefined, 1)];
    const n = 7;
    for (let i = 0; i < n; i++) p.push(box(i % 2 ? '#ffffff' : '#ef5b50', [(w + 10) / n, 4, 24], [-(w + 10) / 2 + ((w + 10) / n) * (i + 0.5), 43, d / 2 + 8], [22, 0, 0], 1));
    p.push(box('#e0503f', [w + 8, 8, d + 6], [0, 48, -2], undefined, 3));
    // 屋根の上のソフトクリーム
    p.push(cone('#e8ad5e', 9, 22, [0, 62, 0], [180, 0, 0]), ball('#fff7ea', [11, 7, 11], [0, 76, 0]), ball('#ffd9e2', [8.4, 6, 8.4], [0, 83, 0]), ball('#fff7ea', [5, 6, 5], [0, 90, 0]));
    return { matte: p };
  },
  bench(o, w, d) {
    const long = Math.max(w, d);
    const wide = w > d;
    const at = (a, y, b2) => (wide ? [a, y, b2] : [b2, y, a]);
    const size = (a, y, b2) => (wide ? [a, y, b2] : [b2, y, a]);
    const deep = Math.min(w, d);
    const p = [-1, 0, 1].map((k) => box(k ? '#c5794a' : '#d38a58', size(long, 3.4, deep / 3 - 1), at(0, o.top - 1.7, (k * deep) / 3), undefined, 1.2));
    for (const k of [-1, 1]) p.push(box('#4b5872', size(4, o.top - 3, deep - 4), at(k * (long / 2 - 9), (o.top - 3) / 2, 0), undefined, 1));
    return { matte: p };
  },

  /* ---- 体育館 ---- */

  stage(o, w, d) {
    const p = [box('#8a5a38', [w, o.top - 4, d], [0, (o.top - 4) / 2, 0]), box('#e0ab6b', [w + 2, 4, d + 2], [0, o.top - 2, 0], undefined, 1)];
    for (let x = -w / 2 + 25; x < w / 2; x += 50) p.push(box('#6f4527', [40, o.top - 13, 1.6], [x, o.top / 2 - 2, d / 2 + 0.4], undefined, 0.6));
    p.push(box('#c4352f', [w + 2, 3, 1.6], [0, o.top - 6, d / 2 + 1.4]));
    p.push(box('#7a4a2b', [26, 24, 16], [0, o.top + 12, -d / 2 + 26], undefined, 2), box('#e0ab6b', [31, 3, 20], [0, o.top + 25, -d / 2 + 26], [8, 0, 0], 1), ball('#ffd04a', [6, 6, 1], [0, o.top + 13, -d / 2 + 34.4], undefined, 14)); // 演台
    return { matte: p };
  },
  seat(o, w, d) {
    const p = [box('#6d7f9c', [w, o.top - 3, d], [0, (o.top - 3) / 2, 0]), box('#dfe6ef', [w, 3, d], [0, o.top - 1.5, 0], undefined, 0.8)];
    for (let z = -d / 2 + 13; z < d / 2; z += 25) p.push(box(((o.x + z * 2) | 0) % 3 ? '#4f9be6' : '#f6bd41', [w - 14, 2.4, 18], [3, o.top + 0.4, z], undefined, 1));
    return { matte: p };
  },
  panel: (o, w, d) => ({ matte: [box('#4b5872', [w, 62, d], [0, 31, 0], undefined, 2), box('#f6bd41', [w + 1, 5, d + 1], [0, 60, 0], undefined, 1.5)] }),
  // 跳び箱：上の段ほど幅が狭い
  vault(o, w, d) {
    const p = [];
    for (let i = 0; i < 3; i++) p.push(box(i % 2 ? '#f0c98c' : '#e2b26c', [w - i * 3, 6.6, d - i * 3], [0, 3.4 + i * 7, 0], undefined, 1), box('#6f4527', [Math.min(16, w / 3), 2.4, d - i * 3 + 0.8], [0, 4 + i * 7, 0], undefined, 0.8));
    p.push(box('#f7f3ea', [w - 5, 7.4, d - 5], [0, o.top - 3.7, 0], undefined, 3));
    return { matte: p };
  },
  lockers(o, w, d) {
    const p = [box('#5f86b8', [w, 56, d], [0, 28, 0], undefined, 1.5)];
    for (let i = 0; i < 5; i++) {
      const x = -w / 2 + (w / 5) * (i + 0.5);
      p.push(box(i % 2 ? '#7fa5d3' : '#8fb3de', [w / 5 - 3, 50, 1.6], [x, 28, d / 2 + 0.4], undefined, 0.6), box('#33465f', [8, 1.6, 1], [x, 46, d / 2 + 1.6]), box('#33465f', [8, 1.6, 1], [x, 42, d / 2 + 1.6]), ball('#ffd04a', [1.6, 1.6, 1.6], [x + 7, 28, d / 2 + 2], undefined, 8));
    }
    return { matte: p };
  },
  // ボールかご
  cart(o, w, d) {
    const frame = [];
    for (const y of [9, 42]) for (const z of [-1, 1]) frame.push(tube('#4b5872', 1.7, 1.7, w, [0, y, z * (d / 2 - 2)], [0, 0, 90]));
    for (const x of [-1, -0.33, 0.33, 1]) for (const z of [-1, 1]) frame.push(tube('#4b5872', 1.4, 1.4, 40, [x * (w / 2 - 2), 24, z * (d / 2 - 2)]));
    const balls = [];
    for (const [layer, y] of [[0, 17], [1, 33], [2, 48]]) {
      for (let i = 0; i < 6 - layer; i++) balls.push(ball(['#ff8a3c', '#ffffff', '#4f9be6', '#f6bd41'][(i + layer) % 4], [9.6, 9.6, 9.6], [((i % 3) - 1) * (w / 3 - 1) + layer * 3, y, (i < 3 ? -1 : 1) * (d / 4)], undefined, 14));
    }
    return { gloss: [...frame, ...balls] };
  },
  // たたんだ卓球台のような、ついたて
  divider(o, w, d) {
    const wide = w > d;
    const n = Math.round(Math.max(w, d) / 45);
    const p = [];
    for (let i = 0; i < n; i++) {
      const a = -Math.max(w, d) / 2 + (Math.max(w, d) / n) * (i + 0.5);
      const l = Math.max(w, d) / n - 3;
      p.push(box(i % 2 ? '#3f9d78' : '#38b28a', wide ? [l, 44, 7] : [7, 44, l], wide ? [a, 27, 0] : [0, 27, a], undefined, 1.5), box('#ffffff', wide ? [l, 2, 7.6] : [7.6, 2, l], wide ? [a, 34, 0] : [0, 34, a]));
      p.push(box('#4b5872', wide ? [6, 6, d] : [w, 6, 6], wide ? [a, 3, 0] : [0, 3, a], undefined, 1));
    }
    return { matte: p };
  },

  /* ---- 屋上 ---- */

  // 階段の出口
  stairhouse(o, w, d) {
    const p = [box('#efe4cd', [w, 66, d], [0, 33, 0], undefined, 2), box('#b9573f', [w + 8, 6, d + 8], [0, 68, 0], undefined, 1.5), box('#cbbda2', [w + 2, 8, d + 2], [0, 4, 0])];
    p.push(box('#3f7f8f', [34, 48, 2], [-14, 25, d / 2 + 0.6], undefined, 0.8), box('#a9dcf5', [18, 14, 1.4], [-14, 38, d / 2 + 1.6]), ball('#ffd04a', [2, 2, 2], [-2, 24, d / 2 + 2.6], undefined, 10));
    p.push(box('#ffd04a', [22, 16, 1.4], [28, 40, d / 2 + 0.6], undefined, 0.8), box('#4b5872', [14, 2, 1], [28, 43, d / 2 + 1.6]), box('#4b5872', [10, 2, 1], [28, 37, d / 2 + 1.6]));
    p.push(tube('#7a8aa5', 1.4, 1.4, 34, [w / 2 - 12, 88, 0]), ...[78, 88, 98].map((y) => box('#7a8aa5', [26 - (y - 78) * 0.5, 1.6, 1.6], [w / 2 - 12, y, 0]))); // アンテナ
    return { matte: p };
  },
  // 貯水タンク：足場のはしごをよじ登って、丸い槽の上に立つ
  tank(o, w, d) {
    const r = w / 2 - 5;
    const p = [];
    for (const x of [-1, 1]) for (const z of [-1, 1]) p.push(tube('#4b5872', 2.4, 2.4, 14, [x * (r - 8), 7, z * (r - 8)]));
    p.push(tube('#8fc4de', r, r, o.top - 14, [0, 12 + (o.top - 14) / 2, 0], undefined, undefined, 32), tube('#dff0f7', r + 2, r + 2, 3, [0, o.top - 1.5, 0], undefined, undefined, 32));
    for (const y of [18, 32]) p.push(ring('#6fa9c8', r, 1.4, [0, y, 0], [90, 0, 0]));
    for (const a of [0, 90, 180, 270]) for (const y of [8, 19, 30, 41]) {
      const [s, c] = [Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180)];
      p.push(box('#ffd04a', [16, 2.6, 3], [s * (r + 3), y, c * (r + 3)], [0, a, 0], 0.8));
    }
    return { gloss: p };
  },
  deck(o, w, d) {
    const p = [box('#7a5034', [w - 4, o.top - 5, d - 4], [0, (o.top - 5) / 2, 0])];
    for (let z = -d / 2 + 5; z < d / 2; z += 10) p.push(box((z / 10) & 1 ? '#c5794a' : '#d38a58', [w + 2, 4, 9], [0, o.top - 2, z], undefined, 0.8));
    for (let x = -w / 2 + 6; x < w / 2; x += 13) p.push(box('#a8643c', [9, o.top - 6, 2], [x, (o.top - 6) / 2, d / 2 - 0.6]), box('#a8643c', [9, o.top - 6, 2], [x, (o.top - 6) / 2, -d / 2 + 0.6]));
    return { matte: p };
  },
  // 太陽光パネル：つるつるの坂
  solar(o, w, d) {
    const p = [plank(o, w, d, '#e8edf4', 4), ...rails(o, w, d, '#aab6c6', 3)];
    const tilt = (Math.atan2(o.rise.to - o.rise.from, w) * 180) / Math.PI;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const x = -w / 2 + (w / 4) * (i + 0.5);
      p.push(box((i + j) % 2 ? '#2f4f9a' : '#3a5fb0', [w / 4 - 3, 1.2, (d - 10) / 3 - 2], [x, topAt(o, o.x + w / 2 + x, o.y) + 0.3, ((j - 1) * (d - 10)) / 3], [0, 0, tilt]));
    }
    for (const s of [-1, 1]) p.push(tube('#4b5872', 2, 2, 20, [-w / 4, 10, s * (d / 2 - 4)]));
    return { gloss: p };
  },
  // 屋上の回る換気扇。回転は createStage の update で付ける
  vent(o, w) {
    const r = w / 2;
    const p = [tube('#7a8aa5', r - 7, r - 3, 14, [0, 7, 0])];
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI) / 7;
      p.push(ball(i % 2 ? '#e8edf4' : '#9fb0c4', [2.4, 15, 8], [Math.cos(a) * (r - 7), 28, Math.sin(a) * (r - 7)], [0, 90 - (i * 180) / 7 + 34, 0], 10));
    }
    p.push(tube('#c3cedb', r - 6, r - 1, 4, [0, 15, 0]), dome('#c3cedb', r - 5, [0, 39, 0], undefined, [1, 0.4, 1]), ball('#ef5b50', [4, 4, 4], [0, 48, 0], undefined, 12));
    return { gloss: p };
  },
  // 室外機。上に配管が通り、先生の目より高い
  aircon(o, w, d) {
    const wide = w > d;
    const p = [box('#eef2f5', [w, 44, d], [0, 24, 0], undefined, 3), box('#7a8aa5', [w - 6, 5, d - 6], [0, 2, 0]), box('#c3cedb', [w + 2, 5, d + 2], [0, 47, 0], undefined, 1.5)];
    for (const k of [-1, 1]) for (const s of [-1, 1]) {
      const at = wide ? [k * w * 0.23, 25, s * (d / 2 + 0.6)] : [s * (w / 2 + 0.6), 25, k * d * 0.23];
      const rot = wide ? [90, 0, 0] : [0, 0, 90];
      p.push(tube('#4b5872', 14, 14, 1.6, at, rot, undefined, 24), tube('#6f7f99', 4, 4, 2.6, at, rot, undefined, 12));
      for (const q of [0, 45, 90, 135]) p.push(box('#93a2b8', wide ? [26, 1.6, 2.4] : [2.4, 26, 1.6], at, wide ? [0, 0, q] : [q, 0, 0]));
    }
    return { matte: p };
  },
  pipe(o, w, d) {
    const p = [];
    for (const z of [-1, 1]) p.push(tube(z > 0 ? '#ef8a4a' : '#7a9ab8', 4.4, 4.4, w, [0, o.top - 5, z * (d / 2 - 5)], [0, 0, 90]));
    for (let x = -w / 2 + 8; x < w / 2; x += (w - 16) / 3) p.push(box('#4b5872', [5, o.top - 3, d], [x, (o.top - 3) / 2, 0], undefined, 1));
    return { gloss: p };
  },

  /* ---- プール ---- */

  // 水路に渡した浮き島
  float(o, w, d) {
    const p = [box('#ffd04a', [w, 6, d], [0, o.top - 3, 0], undefined, 2.6)];
    const along = w > d;
    for (const k of [-0.3, 0, 0.3]) p.push(box('#ff8a3c', along ? [5, 6.4, d - 1] : [w - 1, 6.4, 5], along ? [k * w, o.top - 2.9, 0] : [0, o.top - 2.9, k * d], undefined, 1.4));
    return { gloss: p };
  },
  // ウォータースライダーのやぐら
  tower(o, w, d) {
    const p = [];
    for (const x of [-1, 1]) for (const z of [-1, 1]) p.push(tube('#3b86cf', 3, 3, o.top, [x * (w / 2 - 4), o.top / 2, z * (d / 2 - 4)]), tube('#3b86cf', 1.6, 1.6, 30, [x * (w / 2 - 4), o.top + 15, z * (d / 2 - 4)]));
    p.push(box('#ffd04a', [w, 4, d], [0, o.top - 2, 0], undefined, 1.4));
    for (const y of [10, 22, 34]) p.push(box('#ffffff', [w - 6, 3, 3], [0, y, d / 2 - 3], undefined, 1), box('#ffffff', [w - 6, 3, 3], [0, y, -d / 2 + 3], undefined, 1), box('#ffffff', [3, 3, d - 6], [w / 2 - 3, y, 0], undefined, 1));
    p.push(cone('#ef5b50', w * 0.78, 20, [0, o.top + 39, 0], [0, 45, 0], undefined, 4));
    return { gloss: p };
  },
  // 監視台：はしごで登る高いいす
  guard(o, w, d) {
    const p = [];
    for (const x of [-1, 1]) for (const z of [-1, 1]) p.push(box('#fffaf0', [4, o.top, 4], [x * (w / 2 - 3), o.top / 2, z * (d / 2 - 3)], undefined, 1));
    p.push(box('#ef5b50', [w, 4, d], [0, o.top - 2, 0], undefined, 1.4));
    for (const y of [11, 23, 35]) for (const s of [-1, 1]) p.push(box('#ffd04a', [w - 6, 3, 3], [0, y, s * (d / 2 - 3)], undefined, 1), box('#ffd04a', [3, 3, d - 6], [s * (w / 2 - 3), y, 0], undefined, 1));
    p.push(box('#fffaf0', [w - 6, 22, 3], [0, o.top + 11, -d / 2 + 3], undefined, 1.4), ring('#ef5b50', 7, 2.4, [0, o.top + 11, -d / 2 + 5.4]));
    return { matte: p };
  },
  shower(o, w, d) {
    const p = [box('#5fa8b8', [w, 58, 6], [0, 29, -d / 2 + 3]), box('#fffaf0', [w + 6, 6, d + 6], [0, 62, 0], undefined, 2), box('#d7e6ea', [w, 4, d], [0, 2, 0], undefined, 1)];
    for (let i = 0; i <= 3; i++) p.push(box(i % 3 ? '#e8f3f5' : '#4b8f9f', [4, 58, d], [-w / 2 + 2 + (i * (w - 4)) / 3, 30, 0], undefined, 1));
    for (let i = 0; i < 3; i++) {
      const x = -w / 2 + (w / 3) * (i + 0.5);
      p.push(tube('#aab6c6', 1.4, 1.4, 12, [x, 50, -d / 2 + 10], [70, 0, 0]), cone('#c3cedb', 6, 6, [x, 46, -d / 2 + 16]), box(['#ff9db0', '#ffd04a', '#a8e0c4'][i], [w / 3 - 8, 26, 1.6], [x, 40, d / 2 - 3]));
    }
    return { matte: p };
  },
  // 着替えの小屋：しま模様の板壁
  cabin(o, w, d) {
    const p = [box('#fff6e4', [w, 48, d], [0, 24, 0], undefined, 1.5)];
    const n = Math.round(w / 10);
    for (let i = 0; i < n; i += 2) for (const s of [-1, 1]) p.push(box('#4f9be6', [w / n, 46, 1.2], [-w / 2 + (w / n) * (i + 0.5), 24, s * (d / 2 + 0.3)]));
    for (const s of [1, -1]) p.push(box(s > 0 ? '#d9584a' : '#c94c40', [w + 10, 5, d / 2 + 10], [0, 54, s * (d / 4 + 1)], [s * 22, 0, 0], 1.6));
    p.push(box('#8f5a38', [24, 36, 2], [-18, 18, d / 2 + 1.2], undefined, 0.8), box('#8f5a38', [24, 36, 2], [18, 18, d / 2 + 1.2], undefined, 0.8), ball('#ffd04a', [1.8, 1.8, 1.8], [-10, 18, d / 2 + 3], undefined, 8), ball('#ffd04a', [1.8, 1.8, 1.8], [26, 18, d / 2 + 3], undefined, 8));
    return { matte: p };
  },
  // 積んだビート板
  boards(o, w, d) {
    const colors = ['#ff8a3c', '#4f9be6', '#ffd04a', '#5fc48a'];
    const p = [];
    for (let i = 0; i < 3; i++) for (let y = 0; y < 4; y++) p.push(box(colors[(i + y) % 4], [w / 3 - 3, o.top / 4 - 0.4, d - 2], [-w / 2 + (w / 3) * (i + 0.5) + ((y + i) % 2) * 1.6 - 0.8, (o.top / 4) * (y + 0.5), 0], [0, ((y * 7 + i * 5) % 5) - 2, 0], 1.6));
    return { gloss: p };
  },
};

function buildObstacle(o) {
  const group = new THREE.Group();
  group.position.set(o.x + o.w / 2, 0, o.y + o.h / 2);
  const parts = BUILD[o.kind](o, o.w, o.h);
  if (parts.matte) group.add(solid(merge(parts.matte), matte()));
  if (parts.gloss) group.add(solid(merge(parts.gloss), gloss({ roughness: 0.35 })));
  if (parts.leaf) group.add(solid(merge(parts.leaf), foliage()));
  const bounds = new THREE.Box3().setFromObject(group);
  return { o, group, bounds, fade: 1 };
}

// 流れの向き（ロジックの平面）を、箱の長い辺の回転にする
const yawOf = ({ x, y }) => -Math.atan2(y, x);

// 地面に敷くもの
const FLAT = {
  // 流れるプール。水は createFlow で動かす。まわりに低いふちを付ける
  stream(z) {
    const p = [box('#3aa3d6', [z.w, 1, z.h], [0, 0.5, 0])];
    for (const k of [-1, 1]) p.push(box('#f4f7f8', [z.w + 8, 3.4, 5], [0, 1.6, k * (z.h / 2 + 1.5)], undefined, 1.2), box('#f4f7f8', [5, 3.4, z.h + 8], [k * (z.w / 2 + 1.5), 1.6, 0], undefined, 1.2));
    return { parts: p, extra: { roughness: 0.16 } };
  },
  // 突風の通り道。床の矢じりで向きが分かる
  gust(z) {
    const p = [];
    const [long, wide] = z.flow.x ? [z.w, z.h] : [z.h, z.w];
    for (let a = -long / 2 + 26; a < long / 2 - 10; a += 46) for (const s of [-1, 1]) {
      const yaw = yawOf(z.flow);
      const [u, v] = [a - 5, (s * wide) / 7];
      p.push(box('#3f86c4', [wide * 0.36, 0.7, 6], [u * Math.cos(yaw) + v * Math.sin(yaw), 0.4, -u * Math.sin(yaw) + v * Math.cos(yaw)], [0, (yaw * 180) / Math.PI + s * 42, 0]));
    }
    return { parts: p, extra: { transparent: true, opacity: 0.62 } };
  },
  sandbox(z) {
    const p = [box('#f3d894', [z.w - 6, 2, z.h - 6], [0, 0.2, 0], undefined, 0.8)];
    for (const k of [-1, 1]) p.push(box(k > 0 ? '#ef5b50' : '#4f9be6', [z.w, 5, 5], [0, 2.4, k * (z.h / 2 - 2.5)], undefined, 1.6), box('#f6bd41', [5, 5, z.h], [k * (z.w / 2 - 2.5), 2.4, 0], undefined, 1.6));
    // 砂山と、置き忘れのバケツ
    p.push(ball('#ecca7c', [17, 9, 15], [-26, 0.5, -14]), ball('#f7dfa2', [11, 6, 10], [22, 0.5, 18]), tube('#4f9be6', 5, 3.8, 8, [34, 5, -20]), tube('#ef5b50', 1, 1, 15, [-26, 14, -14]), box('#ef5b50', [8, 5, 0.8], [-22, 19, -14]));
    return { parts: p };
  },
  mat(z) {
    const p = [box('#7fb2ea', [z.w, 5, z.h], [0, 0.4, 0], undefined, 2)];
    const across = z.w > z.h;
    for (const k of [-0.25, 0.25]) p.push(box('#5f95d2', across ? [2, 5.2, z.h - 2] : [z.w - 2, 5.2, 2], across ? [k * z.w, 0.5, 0] : [0, 0.5, k * z.h]));
    for (const k of [-1, 1]) p.push(box('#ffffff', across ? [3, 4, 10] : [10, 4, 3], across ? [k * (z.w / 2 + 1), 0.6, 0] : [0, 0.6, k * (z.h / 2 + 1)], undefined, 1));
    return { parts: p };
  },
  // ワックスのきいた床：鏡のように光る面と、注意の札
  wax: (z) => ({ parts: [box('#cfeaf5', [z.w, 0.8, z.h], [0, 0.35, 0]), ...[-1, 1].map((k) => box('#f6bd41', [1.2, 15, 11], [z.w / 2 - 9 + k * 2.6, 7, -z.h / 2 + 9], [0, 0, k * 18], 0.5))], extra: { roughness: 0.06, metalness: 0.25, transparent: true, opacity: 0.72 } }),
  spring(z) {
    return { parts: [box('#e2b26c', [z.w, 4, z.h], [0, 2.4, 0], undefined, 1.4), box('#ef5b50', [z.w - 6, 1.2, z.h - 6], [0, 4.5, 0], undefined, 0.5), ball('#ffffff', [6, 0.8, 6], [0, 5.1, 0], undefined, 16), ...[-1, 1].map((k) => ring('#4b5872', 3, 1, [k * (z.w / 2 - 6), 1.6, 0], [90, 0, 0]))] };
  },
};

// 通り抜けられる場所。茂みと幕は頭が隠れる高さで、水たまりは地面に平らに置く
const WATER = {
  puddle: [[1.08, 0.3, '#a97f4c', 0.8], [1, 0.45, '#6fc3ec', 0.92], [0.55, 0.6, '#d3f1ff', 0.5]],
  pond: [[1.12, 0.3, '#d9cfae', 1], [1, 0.45, '#3f9fce', 0.95], [0.72, 0.6, '#57b6e0', 0.7], [0.3, 0.75, '#c9efff', 0.5]],
};
function buildZone(z) {
  const group = new THREE.Group();
  if (z.kind === 'canopy') return { z, group }; // 葉は、登れる木（climbtree）の側で作る
  if (z.kind === 'pond') { // 岸の石と、睡蓮の葉
    const rng = createRng(Math.round(z.x));
    const p = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const at = [z.x + Math.cos(a) * z.rx * 1.06, 1, z.y + Math.sin(a) * z.ry * 1.06];
      if (Math.abs(at[0] - 225) > 22) p.push(ball(i % 2 ? '#b9bdc6' : '#d2d6dd', [6 + rng() * 3, 4 + rng() * 2, 5 + rng() * 3], at, undefined, 10));
    }
    for (const [dx, dy, r] of [[-0.45, -0.3, 9], [0.3, -0.5, 7], [-0.1, 0.55, 8]]) p.push(ball('#5fae4c', [r, 0.8, r], [z.x + dx * z.rx, 1.4, z.y + dy * z.ry], undefined, 14), ball('#ffb7cc', [2.6, 2.6, 2.6], [z.x + dx * z.rx, 3, z.y + dy * z.ry], undefined, 8));
    group.add(solid(merge(p), matte()));
  }
  if (WATER[z.kind]) {
    for (const [k, y, color, opacity] of WATER[z.kind]) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshStandardMaterial({ color, roughness: 0.12, transparent: true, opacity, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.scale.set(z.rx * k, z.ry * k, 1);
      m.position.set(z.x - (k < 1 ? z.rx * 0.25 : 0), y, z.y - (k < 1 ? z.ry * 0.25 : 0));
      m.receiveShadow = true;
      group.add(m);
    }
    return { z, group };
  }
  group.position.set(z.x + z.w / 2, 0, z.y + z.h / 2);
  if (FLAT[z.kind]) {
    const { parts, extra } = FLAT[z.kind](z);
    group.add(solid(merge(parts), matte(extra)));
    if (!z.flow) return { z, group };
    const flow = createFlow(z);
    group.add(flow.mesh);
    return { z, group, flow };
  }
  if (z.look === 'sheets' || z.look === 'towels') { // 干した布。さおに掛けて2列に並べ、間に隠れる
    const sheets = z.look === 'sheets';
    const colors = sheets ? ['#ffffff', '#eef4fb', '#fdf3e4'] : ['#ff9db0', '#ffd96a', '#8fd6e8', '#a8e0b4'];
    const [n, high] = [Math.max(2, Math.round(z.w / (sheets ? 29 : 17))), 66];
    const p = [];
    for (const side of [-1, 1]) {
      const at = side * (z.h / 2 - 5);
      p.push(tube('#aab6c6', 1.5, 1.5, z.w + 8, [0, high, at], [0, 0, 90], undefined, 8));
      for (const k of [-1, 1]) p.push(tube('#7a8aa5', 1.8, 2.4, high + 2, [k * (z.w / 2 + 3), high / 2, at], undefined, undefined, 8));
      for (let i = 0; i < n; i++) {
        const [x, w, long] = [-z.w / 2 + (z.w / n) * (i + 0.5), z.w / n - 1.4, high - 6 - (i % 2) * 4];
        p.push(box(colors[(i + (side > 0 ? 1 : 0)) % colors.length], [w, long, 1.8], [x, high - long / 2, at + (i % 2) * 1.6 - 0.8], [0, 0, 0], 0.8));
        if (!sheets) p.push(box('#ffffff', [w, 4, 2.2], [x, high - long + 9, at + (i % 2) * 1.6 - 0.8]));
        for (const k of [-1, 1]) p.push(box('#ef8a4a', [1.8, 5, 4], [x + k * w * 0.36, high - 1, at], undefined, 0.5));
      }
    }
    const mesh = solid(merge(p), matte());
    mesh.material.transparent = true;
    group.add(mesh);
    return { z, group, mesh, shake: 0 };
  }
  if (z.look === 'curtain') { // ステージの幕。ひだのある布で、中が隠れる
    const p = [];
    const n = Math.round(z.w / 9);
    for (const side of [-1, 1]) for (let i = 0; i < n; i++) p.push(tube(i % 2 ? '#c4352f' : '#d94a40', 5.4, 6.2, 66, [-z.w / 2 + (z.w / n) * (i + 0.5), 63, side * (z.h / 2 - 5)], undefined, [1, 1, 0.7], 10));
    p.push(box('#f6bd41', [z.w + 4, 6, z.h], [0, 97, 0], undefined, 2));
    const mesh = solid(merge(p), matte());
    mesh.material.transparent = true;
    group.add(mesh);
    return { z, group, mesh, shake: 0 };
  }
  const rng = createRng(Math.round(z.x));
  const leaf = [];
  const cols = Math.max(2, Math.round(z.w / 20));
  const rows = Math.max(2, Math.round(z.h / 20));
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const s = 13 + rng() * 4;
      const [x, y] = [-z.w / 2 + 11 + (i * (z.w - 22)) / (cols - 1), -z.h / 2 + 11 + (j * (z.h - 22)) / (rows - 1)];
      leaf.push(...leafy(rng() < 0.5 ? '#74c05e' : '#8ed172', [s, 22 + rng() * 9, s], [x + rng() * 3, 18, y + rng() * 3], 76, 8, 10));
    }
  }
  const mesh = solid(merge(leaf), foliage());
  mesh.material.transparent = true;
  group.add(mesh);
  return { z, group, mesh, shake: 0 };
}

// 流れるプールの波と、突風の筋。flow の向きへ動き続け、端まで行くと戻る
function createFlow(z) {
  const wet = z.kind === 'stream';
  const COUNT = wet ? Math.round((z.w * z.h) / 620) : 22;
  const material = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: wet ? 0.5 : 0, depthWrite: false });
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, COUNT);
  mesh.frustumCulled = false;
  const rng = createRng(Math.round(z.x + z.y));
  const seeds = Array.from({ length: COUNT }, () => [rng(), rng() - 0.5, rng(), rng()]);
  const [long, wide] = z.flow.x ? [z.w, z.h] : [z.h, z.w];
  const yaw = yawOf(z.flow);
  const m = new THREE.Object3D();
  m.rotation.y = yaw;
  let power = 0;
  return {
    mesh,
    // on: 吹いているか（水はいつも流れる）
    update(dt, t, on) {
      power += ((wet || on ? 1 : 0) - power) * Math.min(1, dt * 5);
      if (!wet) material.opacity = power * 0.55;
      mesh.visible = power > 0.02;
      if (!mesh.visible) return;
      const speed = wet ? TERRAIN.streamFlow : TERRAIN.gustFlow * 1.8;
      seeds.forEach(([from, side, size, high], i) => {
        const len = wet ? 9 + size * 15 : 34 + size * 46;
        const k = (from + (t * speed * (0.85 + size * 0.3)) / long) % 1;
        const u = -long / 2 + len / 2 + k * (long - len);
        const v = side * (wide - 10) + (wet ? Math.sin(t * 1.6 + i) * 1.6 : 0);
        m.position.set(u * Math.cos(yaw) + v * Math.sin(yaw), wet ? 1.3 : 7 + high * 52, -u * Math.sin(yaw) + v * Math.cos(yaw));
        const fade = Math.sin(k * Math.PI) ** 0.5; // 端で急に消えないように
        m.scale.set(len * fade, wet ? 0.4 : 0.9, (wet ? 1.6 : 0.9) * fade + 0.01);
        m.updateMatrix();
        mesh.setMatrixAt(i, m.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// 噴水の水。soon: もうすぐ上がる（ぽこぽこと小さく湧く）
function createJet(o) {
  const group = new THREE.Group();
  group.position.set(o.x + o.w / 2, o.top, o.y + o.h / 2);
  const water = new THREE.MeshStandardMaterial({ color: '#bfeaff', roughness: 0.15, transparent: true, opacity: 0.72, depthWrite: false });
  const column = new THREE.Mesh(new THREE.CylinderGeometry(7, 10, 1, 14).translate(0, 0.5, 0), water);
  const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), water, 64);
  drops.frustumCulled = false;
  group.add(column, drops);
  const m = new THREE.Object3D();
  const rng = createRng(3);
  const seeds = Array.from({ length: 64 }, () => [rng(), rng() * Math.PI * 2, 0.8 + rng() * 0.4]);
  let power = 0;
  return {
    group,
    update(dt, t, on, soon) {
      power += ((on ? 1 : soon ? 0.2 : 0.07) - power) * Math.min(1, dt * 6);
      column.scale.set(0.5 + power * 0.7, 26 + power * 86, 0.5 + power * 0.7);
      for (let i = 0; i < 64; i++) { // 上がって、傘のように落ちる
        const [from, a, wide] = seeds[i];
        const k = (t * 0.9 + from) % 1;
        const r = k * (10 + power * (o.w / 2 + 2)) * wide;
        m.position.set(Math.cos(a) * r, 26 + power * 86 + Math.sin(k * 2.4) * 26 * power - k * k * (26 + power * 86), Math.sin(a) * r);
        m.scale.setScalar((1.6 + power * 4.6) * (1 - k * 0.4));
        m.updateMatrix();
        drops.setMatrixAt(i, m.matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
    },
  };
}

// 地面の細かい模様と、つや
const FLOOR = { schoolyard: ['sand', 0.95], park: ['turf', 0.95], gym: ['wood', 0.34], rooftop: ['concrete', 0.92], pool: ['tile', 0.6] };

export function createStage(stage) {
  const b = stage.bounds;
  const group = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(b.w, b.h), soil(FLOOR[stage.id][0], { map: groundTexture(stage), roughness: FLOOR[stage.id][1] }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(b.x + b.w / 2, 0, b.y + b.h / 2);
  floor.receiveShadow = true;
  const around = surroundings(stage);
  group.add(floor, around.group);
  const obstacles = stage.obstacles.map((o) => buildObstacle(o));
  const zones = (stage.zones ?? []).map(buildZone);
  for (const o of [...obstacles, ...zones]) group.add(o.group);
  let time = 0;
  const jets = stage.obstacles.filter((o) => o.jet).map(createJet);
  for (const j of jets) group.add(j.group);

  const ray = new THREE.Ray();
  const hit = new THREE.Vector3();
  return {
    group,
    front: around.front,
    rear: around.rear,
    sky: around.sky,
    // 低い画質では、草むらなどの細かい飾りを出さない
    setLevel(level) { for (const g of around.trim ?? []) g.visible = level < 2; },
    rail: around.rail,
    roof: around.roof,
    obstacles,
    // カメラとプレイヤーの間に入った障害物を透かす。ほかのキャラが隠れている分は透かさない
    // world: 遊んでいる最中だけ渡す
    update(points, camera, dt, world = null) {
      time += dt;
      const actors = world?.actors ?? [];
      for (const j of jets) j.update(dt, time, world?.stage.gushing ?? time % 6 > 3.6, world ? world.clock % TERRAIN.jetPeriod > TERRAIN.jetPeriod - TERRAIN.jetTime - 1.2 : false);
      for (const { o, group: g } of obstacles) if (o.spin) g.rotation.y = -time * 3.2;
      for (const q of zones) {
        q.flow?.update(dt, time, world ? world.stage.blowing : time % 5 > 2.6);
        if (!q.mesh) continue;
        // 自分が入っている茂みは透かす。だれかが動いていれば葉が揺れ、長居すると大きく揺れる
        const inside = actors.filter((a) => a.zone === 'bush' && a.x >= q.z.x && a.x <= q.z.x + q.z.w && a.y >= q.z.y && a.y <= q.z.y + q.z.h);
        const stir = inside.some((a) => !concealed(a)) ? 1 : inside.some((a) => a.moving) ? 0.5 : 0;
        q.shake += (stir - q.shake) * Math.min(1, dt * 6);
        q.group.rotation.z = Math.sin(time * 27) * 0.05 * q.shake;
        q.group.scale.y = 1 + Math.sin(time * 21) * 0.05 * q.shake;
        q.mesh.material.opacity += ((inside.some((a) => a.isPlayer) ? 0.45 : 1) - q.mesh.material.opacity) * Math.min(1, dt * 9);
      }
      for (const ob of obstacles) {
        const covers = points.some((p) => {
          ray.origin.set(p.x, 30 + (p.z ?? 0), p.y);
          ray.direction.copy(camera.position).sub(ray.origin);
          const reach = ray.direction.length();
          ray.direction.normalize();
          return ray.intersectBox(ob.bounds, hit) !== null && hit.distanceTo(ray.origin) < reach;
        });
        ob.fade += ((covers ? 0.28 : 1) - ob.fade) * Math.min(1, dt * 9);
        for (const m of ob.group.children) {
          const clear = ob.fade < 0.98;
          if (m.material.transparent !== clear) m.material.needsUpdate = true; // 描画の準備をやり直さないと、不透明のまま残ることがある
          m.material.transparent = clear;
          m.material.opacity = m.material.transparent ? ob.fade : 1;
        }
      }
    },
  };
}
