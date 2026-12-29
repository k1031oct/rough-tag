// 模様と表情の画像を、その場でキャンバスに描いて作る（画像素材は使わない）。
import * as THREE from 'three';
import { createRng } from '../logic/rng.js';

const cache = new Map();
const once = (key, make) => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
};
const canvas = (w, h) => {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  return [cv, cv.getContext('2d')];
};

/* ---- 体表：部品の色に掛け合わせる明暗の模様。上下左右がつながる ---- */

const N = 256; // 描くときの座標の幅
const FINE = 2; // 座標1あたりの画素数
export const TILE = 46; // 模様1枚が覆う大きさ（ワールドの長さ）

// 端をまたぐ絵は、反対側にも描いてつなぐ
function wrapped(c, x, y, r, draw) {
  for (const dx of [0, x < r ? N : x > N - r ? -N : null]) {
    if (dx === null) continue;
    for (const dy of [0, y < r ? N : y > N - r ? -N : null]) {
      if (dy === null) continue;
      c.save();
      c.translate(x + dx, y + dy);
      draw();
      c.restore();
    }
  }
}
const scatter = (c, rng, n, r, draw) => {
  for (let i = 0; i < n; i++) wrapped(c, rng() * N, rng() * N, r, draw);
};

// 大きくぼんやりした濃淡
const clumps = (c, rng, n, dark, light, size = 34) => scatter(c, rng, n, size * 1.4, () => {
  const r = size * (0.6 + rng() * 0.8);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  const tone = rng() < 0.5 ? dark : light;
  g.addColorStop(0, tone);
  g.addColorStop(1, tone.replace(/[\d.]+\)$/, '0)'));
  c.fillStyle = g;
  c.fillRect(-r, -r, r * 2, r * 2);
});

const BASE = {
  // 短い毛足。下の毛に上の毛がかぶさるよう、下から順に植える。1本ごとに根元は暗く、毛先は明るい
  fur(c, rng) {
    clumps(c, rng, 90, 'rgba(120,80,90,0.06)', 'rgba(255,255,255,0.16)', 22);
    const COUNT = 3400;
    for (let i = 0; i < COUNT; i++) {
      const [x, y] = [rng() * N, N * (1 - i / COUNT)];
      const flow = Math.sin((x / N) * 12.566 + Math.sin((y / N) * 6.283) * 1.6) * 2.6 + Math.sin((y / N) * 18.85 + (x / N) * 6.283) * 1.4; // 束ごとに、同じ向きへなびく
      const [l, w] = [8 + rng() * 5, 1 + rng() * 0.8];
      const bend = flow + (rng() - 0.5) * 3.4;
      const [dark, light] = [0.07 + rng() * 0.09, 0.3 + rng() * 0.42];
      wrapped(c, x, y, 16, () => {
        for (const [dx, wide, color] of [[0.9, w * 1.25, `rgba(112,74,88,${dark})`], [0, w, `rgba(255,255,255,${light})`]]) {
          c.fillStyle = color;
          c.beginPath();
          c.moveTo(dx - wide, 0);
          c.quadraticCurveTo(dx + bend * 0.3 - wide, l * 0.6, dx + bend, l);
          c.quadraticCurveTo(dx + bend * 0.3 + wide, l * 0.6, dx + wide, 0);
          c.fill();
        }
      });
    }
  },
  // うろこ状に重なる羽
  feather(c, rng) {
    const [w, h] = [N / 6, N / 8];
    for (let row = 0; row <= 9; row++) {
      for (let i = -1; i <= 6; i++) {
        const x = (i + (row % 2) / 2) * w + w / 2;
        const y = row * h;
        const g = c.createLinearGradient(0, y - h, 0, y + h * 0.7);
        g.addColorStop(0, 'rgba(60,40,70,0.34)');
        g.addColorStop(0.75, 'rgba(255,255,255,0.3)');
        g.addColorStop(1, 'rgba(255,255,255,0.65)');
        c.fillStyle = g;
        c.strokeStyle = 'rgba(50,35,60,0.3)';
        c.lineWidth = 2;
        c.beginPath();
        c.ellipse(x, y - h * 0.35, w * 0.52, h * 1.02, 0, 0, Math.PI);
        c.fill();
        c.stroke();
        c.lineWidth = 0.6; // 羽の軸と、そこから分かれる筋
        c.beginPath();
        c.moveTo(x, y - h * 0.2);
        c.lineTo(x, y + h * 0.56);
        for (let k = -4; k <= 4; k++) {
          c.moveTo(x, y - h * 0.1 + Math.abs(k) * 1.4);
          c.lineTo(x + k * w * 0.1, y + h * (0.5 - Math.abs(k) * 0.07));
        }
        c.stroke();
      }
    }
    scatter(c, rng, 300, 10, () => { c.fillStyle = 'rgba(40,30,50,0.07)'; c.fillRect(0, 0, 1.5, 9); });
  },
  // 葉のかたまり
  leaf(c, rng) {
    scatter(c, rng, 420, 24, () => {
      c.rotate(rng() * 6.28);
      c.fillStyle = rng() < 0.5 ? `rgba(20,60,30,${0.1 + rng() * 0.2})` : `rgba(255,255,190,${0.12 + rng() * 0.28})`;
      c.beginPath();
      c.ellipse(0, 0, 13, 6, 0, 0, 6.3);
      c.fill();
    });
  },
};
const MARK = {
  plain() {},
  spots(c, rng) {
    c.fillStyle = 'rgba(60,35,45,0.42)';
    scatter(c, rng, 13, 30, () => {
      c.beginPath();
      c.ellipse(0, 0, 12 + rng() * 11, 10 + rng() * 9, rng() * 3, 0, 6.3);
      c.fill();
    });
  },
  speckle(c, rng) {
    scatter(c, rng, 90, 8, () => {
      c.fillStyle = rng() < 0.6 ? 'rgba(60,35,40,0.2)' : 'rgba(255,255,255,0.5)';
      c.beginPath();
      c.arc(0, 0, 2 + rng() * 4, 0, 6.3);
      c.fill();
    });
  },
  stripes(c) {
    c.strokeStyle = 'rgba(60,35,45,0.4)';
    c.lineWidth = 15;
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      for (let x = -8; x <= N + 8; x += 8) c.lineTo(x, 32 + i * 64 + Math.sin((x / N) * Math.PI * 4) * 9);
      c.stroke();
    }
  },
  // 水玉：1枚に4×4個、互い違いに並べる
  dots(c) {
    c.fillStyle = 'rgba(60,35,45,0.34)';
    for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) wrapped(c, j * 64 + (i % 2) * 32, i * 32, 12, () => { c.beginPath(); c.arc(0, 0, 9, 0, 6.3); c.fill(); });
  },
  // 市松
  check(c) {
    c.fillStyle = 'rgba(60,35,45,0.3)';
    for (let i = 0; i < 8; i++) for (let j = i % 2; j < 8; j += 2) c.fillRect(j * 32, i * 32, 32, 32);
  },
  // 星：大きさと傾きをばらけさせる
  stars(c, rng) {
    c.fillStyle = 'rgba(40,24,70,0.46)';
    for (let i = 0; i < 16; i++) {
      const [x, y] = [(i % 4) * 64 + 14 + rng() * 34, Math.floor(i / 4) * 64 + 14 + rng() * 34];
      const [r, turn] = [9 + rng() * 9, rng() * 6.28];
      wrapped(c, x, y, r, () => {
        c.beginPath();
        for (let k = 0; k < 10; k++) c.lineTo(Math.cos(turn + k * 0.6283) * r * (k % 2 ? 0.45 : 1), Math.sin(turn + k * 0.6283) * r * (k % 2 ? 0.45 : 1));
        c.fill();
      });
    }
  },
  // うし柄：いくつかの丸がつながった、ふちのはっきりした大きな斑点
  cow(c, rng) {
    c.fillStyle = 'rgba(48,30,42,0.62)';
    for (let i = 0; i < 7; i++) {
      const spots = Array.from({ length: 4 }, () => [(rng() - 0.5) * 30, (rng() - 0.5) * 30, 13 + rng() * 9, 10 + rng() * 9]); // 端をまたぐ分も同じ形になるよう、先に決める
      wrapped(c, rng() * N, rng() * N, 60, () => {
        c.beginPath();
        for (const [x, y, rx, ry] of spots) { c.moveTo(x + rx, y); c.ellipse(x, y, rx, ry, 0, 0, 6.3); }
        c.fill();
      });
    }
  },
  patches(c, rng) {
    scatter(c, rng, 5, 70, () => {
      const g = c.createRadialGradient(0, 0, 10, 0, 0, 58);
      g.addColorStop(0, 'rgba(70,40,50,0.42)');
      g.addColorStop(0.75, 'rgba(70,40,50,0.36)');
      g.addColorStop(1, 'rgba(70,40,50,0)');
      c.fillStyle = g;
      c.fillRect(-60, -60, 120, 120);
    });
  },
};
export const PATTERNS = Object.keys(MARK);

export function coatTexture(base, mark = 'plain') {
  return once(`${base}/${mark}`, () => {
    const rng = createRng(base.length * 31 + mark.length);
    // 模様の上にも毛の筋を重ね、なじませる
    return tile('#f8f5f6', (c) => { MARK[mark](c, rng); BASE[base](c, rng); });
  });
}
// 上下左右がつながる画像
function tile(ground, draw) {
  const [cv, c] = canvas(N * FINE, N * FINE);
  c.scale(FINE, FINE);
  c.fillStyle = ground;
  c.fillRect(0, 0, N, N);
  draw(c);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/* ---- 物の表面 ---- */

// 塗りむら：はけの跡と、小さなしみ
export const grainTexture = () => once('grain', () => {
  const rng = createRng(21);
  return tile('#f4f2f0', (c) => {
    clumps(c, rng, 46, 'rgba(110,80,70,0.07)', 'rgba(255,255,255,0.5)', 44);
    scatter(c, rng, 260, 40, () => {
      c.fillStyle = rng() < 0.5 ? `rgba(100,70,60,${0.02 + rng() * 0.035})` : `rgba(255,255,255,${0.1 + rng() * 0.22})`;
      c.fillRect(-20, 0, 20 + rng() * 20, 0.6 + rng() * 1.2);
    });
    scatter(c, rng, 380, 4, () => {
      c.fillStyle = `rgba(90,60,50,${0.04 + rng() * 0.07})`;
      c.fillRect(0, 0, 0.6 + rng(), 0.6 + rng());
    });
  });
});

// 地面の細かい模様。明るさだけを使い、ステージの絵に掛け合わせる
const DETAIL = {
  sand(c, rng) {
    clumps(c, rng, 40, 'rgba(0,0,0,0.12)', 'rgba(255,255,255,0.14)', 40);
    scatter(c, rng, 5200, 3, () => {
      const s = 0.5 + rng() * 1.1;
      c.fillStyle = rng() < 0.5 ? `rgba(0,0,0,${0.08 + rng() * 0.2})` : `rgba(255,255,255,${0.1 + rng() * 0.3})`;
      c.fillRect(0, 0, s, s);
    });
    scatter(c, rng, 46, 6, () => { // 小石。下に影、上に光
      const r = 1.2 + rng() * 2.2;
      oval(c, 0.6, 0.8, r, r * 0.8, 'rgba(0,0,0,0.32)');
      oval(c, 0, 0, r, r * 0.75, 'rgba(205,205,205,1)');
      oval(c, -r * 0.25, -r * 0.25, r * 0.45, r * 0.3, 'rgba(255,255,255,0.8)');
    });
  },
  turf(c, rng) {
    clumps(c, rng, 60, 'rgba(0,0,0,0.2)', 'rgba(255,255,255,0.16)', 34);
    scatter(c, rng, 3400, 14, () => {
      const [l, bend] = [6 + rng() * 8, (rng() - 0.5) * 7];
      c.fillStyle = rng() < 0.45 ? `rgba(0,0,0,${0.1 + rng() * 0.2})` : `rgba(255,255,255,${0.1 + rng() * 0.3})`;
      c.beginPath();
      c.moveTo(-0.8, 0);
      c.lineTo(bend, -l);
      c.lineTo(0.8, 0);
      c.fill();
    });
  },
  // 打ちっぱなしの床：細かい粒と、ひび
  concrete(c, rng) {
    clumps(c, rng, 60, 'rgba(0,0,0,0.14)', 'rgba(255,255,255,0.16)', 44);
    scatter(c, rng, 3800, 3, () => {
      const s = 0.4 + rng() * 0.9;
      c.fillStyle = rng() < 0.5 ? `rgba(0,0,0,${0.06 + rng() * 0.16})` : `rgba(255,255,255,${0.08 + rng() * 0.2})`;
      c.fillRect(0, 0, s, s);
    });
  },
  // すべり止めの付いた小さなタイル
  tile(c, rng) {
    for (let y = 0; y < N; y += 16) for (let x = 0; x < N; x += 16) {
      c.fillStyle = `rgba(255,255,255,${0.06 + rng() * 0.2})`;
      c.fillRect(x + 1, y + 1, 14, 14);
    }
    clumps(c, rng, 24, 'rgba(0,0,0,0.08)', 'rgba(255,255,255,0.1)', 40);
  },
  wood(c, rng) {
    clumps(c, rng, 26, 'rgba(0,0,0,0.08)', 'rgba(255,255,255,0.1)', 50);
    scatter(c, rng, 700, 60, () => {
      c.fillStyle = rng() < 0.6 ? `rgba(0,0,0,${0.03 + rng() * 0.09})` : `rgba(255,255,255,${0.04 + rng() * 0.12})`;
      c.fillRect(-30, 0, 24 + rng() * 32, 0.4 + rng() * 0.7);
    });
  },
};
export const detailTexture = (kind) => once(`detail/${kind}`, () => tile('#bababa', (c) => DETAIL[kind](c, createRng(5))));

// 足元に落ちる、ぼんやりした丸い影
export const blobTexture = () => once('blob', () => {
  const [cv, c] = canvas(128, 128);
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, a] of [[0, 0.62], [0.3, 0.5], [0.6, 0.2], [1, 0]]) g.addColorStop(at, `rgba(58,26,30,${a})`);
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  return finish(cv);
});

/* ---- 表情 ---- */

const INK = '#241c2e';
export const MOODS = ['normal', 'foul', 'dizzy', 'scared', 'happy', 'angry'];
// 顔の画像が覆う範囲（頭の球の角度）。中央が正面
export const FACE = { phi: 1.05, top: 0.9, bottom: 2.15, rx: 18, ry: 16.4 };
const U = 16; // 長さ1あたりの画素数

function curve(c, points, width, color) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(points[0], points[1]);
  if (points.length === 6) c.quadraticCurveTo(...points.slice(2));
  else for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.stroke();
}
function oval(c, x, y, rx, ry, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, 6.3);
  c.fill();
}

// 目に映る空の光。両目とも同じ側（左上）に入れる
const shine = (c, k, s, y = 0) => { oval(c, -0.7 * k * s, y - 1 * s, 0.85 * s, 0.95 * s, '#fff'); oval(c, 0.8 * k * s, y + 0.9 * s, 0.38 * s, 0.4 * s, 'rgba(255,255,255,0.75)'); };

// k: 右目=1 左目=-1。原点は目の中心、上が負。x は外側が正になるよう反転して描く
const EYES = {
  // ふだんは力の抜けた顔。calm: dot（ぼーっとした点目）/ line（閉じかけの線）/ lid（眠そうな半目）
  normal(c, k, o) {
    if (o.calm === 'dot') { oval(c, 0, 0, 2.5, 3, o.line); oval(c, 0.2, 1.2, 1.7, 1.3, 'rgba(150,110,170,0.35)'); shine(c, k, 1); }
    else if (o.calm === 'line') curve(c, [-4, -0.4, 0, 2.2, 4, 0.2], 1.9, o.line);
    else { // まぶたは平らで、目じりが少し下がる（悪い顔は逆に、目頭が下がる）
      c.save();
      c.beginPath();
      c.moveTo(-8, -1.2);
      c.lineTo(8, 0.4);
      c.lineTo(8, 9);
      c.lineTo(-8, 9);
      c.clip();
      oval(c, 0, 0, 4.7, 4.5, '#fff');
      oval(c, -0.2, 0.9, 2.3, 2.7, INK);
      shine(c, k, 0.7, 0.9);
      c.restore();
      curve(c, [-4.9, -0.9, 5.1, 0.1], 1.8, o.line);
    }
    if (o.brow) curve(c, [-3, -6.2, 0, -7, 3.4, -5.8], 1.7, o.brow);
  },
  // 悪い顔：重いまぶたの半目。全キャラ共通の記号
  foul(c, k, o) {
    c.save();
    c.beginPath(); // まぶたの線（内側へ下がる）より下だけを描く
    c.moveTo(-8, 1.2);
    c.lineTo(8, -2.4);
    c.lineTo(8, 9);
    c.lineTo(-8, 9);
    c.clip();
    oval(c, 0, 0.6, 5.8, 5.2, '#fff');
    oval(c, -1.4 * k * k, 1.4, 2.7, 3, INK);
    oval(c, -0.6, 0.6, 0.8, 0.8, '#fff');
    c.restore();
    curve(c, [-6.2, 1, 6.4, -2.6], 2.6, o.line);
    curve(c, [-5.6, -3.6, 6, -7.2], 1.7, o.line);
  },
  // ぐるぐる目
  dizzy(c, k, o) {
    if (o.white) oval(c, 0, 0, 6.2, 6.4, '#fff');
    c.strokeStyle = INK;
    c.lineWidth = 1.5;
    c.lineCap = 'round';
    c.beginPath();
    for (let a = 0; a < 15.4; a += 0.25) c.lineTo(Math.cos(a * k) * a * 0.36, Math.sin(a) * a * 0.36);
    c.stroke();
  },
  scared(c, k, o) {
    oval(c, 0, 0, 5.8, 7, o.white ? '#fff' : INK);
    oval(c, 0, 0, 5, 6.2, '#fff');
    oval(c, 0, 0.6, 1.7, 2, INK);
    curve(c, [-4.6, -10, 0, -9.4, 5.2, -7], 1.6, o.line);
  },
  happy(c, k, o) { curve(c, [-4.6, 2, 0, -7.6, 4.6, 2], 2.4, o.line); },
  angry(c) {
    oval(c, 0, 0.8, 4, 4.4, INK);
    oval(c, 0.6, -0.4, 1.2, 1.2, '#ff5a45');
    curve(c, [-6.4, -2.6, 6.6, -8.4], 3.4, '#1d4a36');
  },
};

const finish = (cv) => {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

// look: { white: 白目を敷く, line: 線の色, brow: 眉の色, beak: くちばし }
export function faceTexture(mood, look) {
  return once(`face/${mood}/${JSON.stringify(look)}`, () => {
    const [cv, c] = canvas(Math.round(FACE.phi * 2 * FACE.rx * U), Math.round((FACE.bottom - FACE.top) * FACE.ry * U));
    c.translate(cv.width / 2, (Math.PI / 2 - FACE.top) * FACE.ry * U);
    c.scale(U, U);
    if (mood === 'foul') { // 額に落ちる影。ふだんのゆるさとの落差を付ける
      c.save();
      c.scale(1.5, 0.62);
      const g = c.createRadialGradient(0, -6, 2, 0, -6, 11);
      g.addColorStop(0, 'rgba(52,24,86,0.62)');
      g.addColorStop(1, 'rgba(52,24,86,0)');
      c.fillStyle = g;
      c.fillRect(-12, -18, 24, 24);
      c.restore();
    }
    for (const k of [1, -1]) {
      c.save();
      c.translate((look.eyeX ?? 8.8) * k, look.eyeY ?? 0.4);
      const big = mood === 'foul' ? 1.28 : 1; // 悪い顔だけ、目がかっと大きくなる
      c.scale(k * big, big);
      EYES[mood](c, k, look);
      c.restore();
      if (mood === 'normal' && !look.beak) oval(c, 14 * k, 5.4, 2.7, 1.6, 'rgba(255,120,130,0.4)');
      if (mood === 'happy') oval(c, 13.4 * k, 3.6, 2.8, 1.7, 'rgba(255,110,130,0.6)');
      // くちばしのキャラは、付け根の横の線で口元を見せる
      if (look.beak && mood === 'foul') curve(c, [5 * k, 6.4, 10 * k, 7, 11.4 * k, 1.8], 1.5, look.line);
      if (look.beak && mood === 'happy') curve(c, [5 * k, 5, 8 * k, 6, 9 * k, 2.6], 1.3, look.line);
    }
    if (mood === 'scared') { // 青ざめた額と汗
      for (const x of [-6, -3, 0, 3]) curve(c, [x, -10.4, x, -7 + Math.abs(x) * 0.2], 0.9, 'rgba(70,110,210,0.75)');
      oval(c, 14.6, -5.4, 1.6, 2.4, '#8fd4ff');
    }
    return finish(cv);
  });
}

// 鼻先（マズル）に貼る口。幅 2 高さ 2 の座標で描く
const MOUTHS = {
  // o: ぽかんと開いた口 / flat: まっすぐ / frown: への字 / なし: 小さなω
  normal(c, kind) {
    if (kind === 'o') oval(c, 0, 0.42, 0.13, 0.15, '#8c2a3e');
    else if (kind === 'flat') curve(c, [-0.2, 0.4, 0.2, 0.42], 0.09, INK);
    else if (kind === 'frown') curve(c, [-0.24, 0.5, 0, 0.3, 0.24, 0.5], 0.09, INK);
    else { curve(c, [-0.28, 0.32, -0.14, 0.52, 0, 0.34], 0.085, INK); curve(c, [0, 0.34, 0.14, 0.52, 0.28, 0.32], 0.085, INK); }
  },
  // ニヤリ：片側へつり上がった大きな口と歯
  foul(c) {
    c.fillStyle = '#fff';
    c.strokeStyle = INK;
    c.lineWidth = 0.1;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(-0.7, 0.16);
    c.quadraticCurveTo(0, 0.5, 0.86, -0.16);
    c.quadraticCurveTo(0.56, 0.94, -0.06, 0.8);
    c.quadraticCurveTo(-0.5, 0.68, -0.7, 0.16);
    c.fill();
    c.stroke();
    for (const [x, a, b] of [[-0.3, 0.36, 0.72], [0.02, 0.38, 0.82], [0.34, 0.28, 0.76], [0.62, 0.08, 0.5]]) curve(c, [x, a, x, b], 0.05, INK);
  },
  dizzy(c) { curve(c, [-0.44, 0.5, -0.22, 0.34, 0, 0.5, 0.22, 0.34, 0.44, 0.5], 0.09, INK); },
  scared(c) {
    c.fillStyle = '#7a2438';
    c.strokeStyle = INK;
    c.lineWidth = 0.09;
    c.beginPath();
    c.moveTo(-0.46, 0.7);
    for (let i = 0; i <= 4; i++) c.lineTo(-0.46 + i * 0.23, i % 2 ? 0.22 : 0.32);
    for (let i = 0; i <= 4; i++) c.lineTo(0.46 - i * 0.23, i % 2 ? 0.62 : 0.72);
    c.closePath();
    c.fill();
    c.stroke();
  },
  happy(c) {
    c.fillStyle = '#8c2a3e';
    c.strokeStyle = INK;
    c.lineWidth = 0.09;
    c.beginPath();
    c.moveTo(-0.6, 0.22);
    c.quadraticCurveTo(0, 0.4, 0.6, 0.22);
    c.quadraticCurveTo(0.42, 0.96, 0, 0.96);
    c.quadraticCurveTo(-0.42, 0.96, -0.6, 0.22);
    c.fill();
    c.stroke();
    oval(c, 0, 0.78, 0.26, 0.13, '#ff8fa0');
  },
};
MOUTHS.angry = MOUTHS.normal;

export function mouthTexture(mood, kind) {
  return once(`mouth/${mood}/${kind}`, () => {
    const [cv, c] = canvas(256, 256);
    c.translate(128, 128);
    c.scale(128, 128);
    if (mood === 'foul') c.scale(1.12, 1.12);
    MOUTHS[mood](c, kind);
    return finish(cv);
  });
}
