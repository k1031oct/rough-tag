// 校庭の背景と障害物。素材画像は使わず、2px単位のドットで描く。
import { createRng } from '../logic/rng.js';

export function buildGround(stage, w, h, scale) {
  const cv = document.createElement('canvas');
  cv.width = w * scale;
  cv.height = h * scale;
  const c = cv.getContext('2d');
  c.scale(scale, scale);
  const rng = createRng(7);
  const b = stage.bounds;
  c.fillStyle = '#5f9a55';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) {
    c.fillStyle = rng() < 0.5 ? '#558c4c' : '#6ba75f';
    c.fillRect(Math.floor((rng() * w) / 2) * 2, Math.floor((rng() * h) / 2) * 2, 4, 2);
  }
  c.fillStyle = '#e3c48f';
  c.fillRect(b.x, b.y, b.w, b.h);
  for (let i = 0; i < 1100; i++) {
    c.fillStyle = rng() < 0.6 ? '#d9b87f' : '#ecd2a3';
    c.fillRect(b.x + Math.floor((rng() * (b.w - 4)) / 2) * 2, b.y + Math.floor((rng() * (b.h - 4)) / 2) * 2, rng() < 0.3 ? 4 : 2, 2);
  }
  // 白線のトラック
  c.strokeStyle = 'rgba(255,255,255,0.55)';
  c.lineWidth = 4;
  c.beginPath();
  c.roundRect(b.x + 44, b.y + 40, b.w - 88, b.h - 80, 150);
  c.stroke();
  // 柵
  c.fillStyle = '#7a5134';
  c.fillRect(b.x - 6, b.y - 8, b.w + 12, 6);
  c.fillRect(b.x - 6, b.y + b.h, b.w + 12, 6);
  for (let x = b.x - 6; x <= b.x + b.w; x += 24) {
    c.fillStyle = '#93653f';
    c.fillRect(x, b.y - 18, 8, 20);
    c.fillRect(x, b.y + b.h - 6, 8, 18);
  }
  c.fillStyle = '#7a5134';
  c.fillRect(b.x - 8, b.y - 8, 6, b.h + 14);
  c.fillRect(b.x + b.w + 2, b.y - 8, 6, b.h + 14);
  return cv;
}

const block = (c, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };

// 足元の矩形は当たり判定と一致させ、高さは上へ伸ばして描く。
const DRAW = {
  shed(c, { x, y, w, h }) {
    block(c, x, y + h - 34, w, 34, '#b9c2cf');
    for (let i = 8; i < w - 4; i += 12) block(c, x + i, y + h - 34, 2, 34, '#9aa5b5');
    block(c, x + w / 2 - 16, y + h - 28, 32, 28, '#7d8aa0');
    block(c, x + w / 2 - 1, y + h - 28, 2, 28, '#56617a');
    block(c, x - 4, y - 26, w + 8, h - 10, '#c4574b');
    block(c, x - 4, y - 26, w + 8, 6, '#dd7467');
    for (let i = 8; i < w; i += 16) block(c, x + i, y - 20, 2, h - 16, '#a8443b');
  },
  hedge(c, { x, y, w, h }) {
    block(c, x, y + h - 20, w, 20, '#2f6b3a');
    block(c, x, y - 14, w, h, '#4c9a4a');
    block(c, x, y - 14, w, 4, '#74bd63');
    for (let j = y - 6; j < y + h - 18; j += 10) for (let i = x + 4 + ((j - y) % 20 ? 6 : 0); i < x + w - 4; i += 14) block(c, i, j, 4, 2, '#3b8040');
  },
  tree(c, { x, y, w, h }) {
    const m = x + w / 2;
    block(c, m - 8, y - 6, 16, h + 6, '#7a5134');
    block(c, m - 8, y - 6, 5, h + 6, '#93653f');
    block(c, x - 8, y - 46, w + 16, 36, '#3f8b45');
    block(c, x, y - 60, w, 60, '#3f8b45');
    block(c, x + 2, y - 58, w - 12, 20, '#66b257');
    block(c, x - 6, y - 44, 18, 12, '#66b257');
  },
  gym(c, { x, y, w, h }) {
    const bar = (a, b, p, q) => { c.beginPath(); c.moveTo(a, b); c.lineTo(p, q); c.stroke(); };
    block(c, x, y, w, h, 'rgba(90,60,40,0.18)');
    c.lineWidth = 6;
    for (const [oy, col] of [[0, '#2f6fb0'], [h, '#3f8fd8']]) {
      c.strokeStyle = col;
      for (let i = 0; i <= 3; i++) bar(x + 3 + (i * (w - 6)) / 3, y + oy - 3, x + 3 + (i * (w - 6)) / 3, y + oy - 46);
      bar(x, y + oy - 44, x + w, y + oy - 44);
      bar(x, y + oy - 22, x + w, y + oy - 22);
    }
    c.strokeStyle = '#f2b63c';
    for (let i = 0; i <= 3; i++) bar(x + 3 + (i * (w - 6)) / 3, y - 44, x + 3 + (i * (w - 6)) / 3, y + h - 44);
  },
  tires(c, { x, y, w, h }) {
    const n = Math.round(w / 32);
    for (let i = 0; i < n; i++) {
      const cx = x + (w / n) * (i + 0.5);
      const col = ['#e2574c', '#f2b63c', '#4a90d9'][i % 3];
      c.fillStyle = '#2f2b38';
      c.beginPath(); c.ellipse(cx, y + h - 12, w / n / 2, 14, 0, 0, 7); c.fill();
      c.fillStyle = col;
      c.beginPath(); c.ellipse(cx, y + h - 17, w / n / 2 - 1, 13, 0, 0, 7); c.fill();
      c.fillStyle = '#4b3a2c';
      c.beginPath(); c.ellipse(cx, y + h - 17, w / n / 5, 5, 0, 0, 7); c.fill();
    }
  },
  flowers(c, { x, y, w, h }) {
    block(c, x, y, w, h, '#a8643f');
    block(c, x + 4, y + 2, w - 8, h - 10, '#5b3c28');
    for (let i = 8; i < w - 8; i += 12) {
      block(c, x + i, y - 2 + (i % 24 ? 6 : 0), 2, 10, '#4c9a4a');
      block(c, x + i - 2, y - 6 + (i % 24 ? 6 : 0), 6, 6, ['#ff8fa3', '#ffe066', '#ffffff'][(i / 4) % 3]);
    }
  },
};

export const drawObstacle = (c, o) => DRAW[o.kind](c, o);
