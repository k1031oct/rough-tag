// 地面の絵と、場外の景色。ステージごとに1つずつ。
import * as THREE from 'three';
import { createRng } from '../logic/rng.js';
import { foliage, gloss, matte, soil } from './materials.js';
import { ball, box, cone, leafy, merge, part, ring, starGeometry, tube } from './shapes.js';

export function solid(geometry, material) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/* ---- 地面 ---- */

// 先生の巡回路。band: 帯の色, prints: 足あとの色
function trail(c, b, stage, band, prints) {
  const path = stage.patrol.map(([x, y]) => [x - b.x, y - b.y]);
  c.lineJoin = 'round';
  c.beginPath();
  path.forEach(([x, y]) => c.lineTo(x, y));
  c.closePath();
  c.strokeStyle = band;
  c.lineWidth = 20;
  c.stroke();
  c.fillStyle = prints;
  path.forEach(([x, y], i) => {
    const [x2, y2] = path[(i + 1) % path.length];
    const l = Math.hypot(x2 - x, y2 - y);
    const a = Math.atan2(y2 - y, x2 - x);
    for (let d = 10, k = 0; d < l - 4; d += 15, k++) {
      c.save();
      c.translate(x + Math.cos(a) * d, y + Math.sin(a) * d);
      c.rotate(a);
      for (const t of [-0.5, 0, 0.5]) { // 三本指
        c.save();
        c.translate(0, k % 2 ? 5 : -5);
        c.rotate(t);
        c.fillRect(0, -0.8, 6, 1.6);
        c.restore();
      }
      c.restore();
    }
  });
}

const speck = (c, b, rng, n, colors) => {
  for (let i = 0; i < n; i++) {
    c.fillStyle = colors[Math.floor(rng() * colors.length)];
    const s = 0.5 + rng() * 1.1;
    c.fillRect(rng() * b.w, rng() * b.h, s, s);
  }
};
const blotch = (c, b, rng, n, tones) => { // 大きな色むら
  for (let i = 0; i < n; i++) {
    const [x, y, r] = [rng() * b.w, rng() * b.h, 40 + rng() * 90];
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    const tone = tones[Math.floor(rng() * tones.length)];
    g.addColorStop(0, `rgba(${tone},0.16)`);
    g.addColorStop(1, `rgba(${tone},0)`);
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
};

const GROUND = {
  schoolyard(c, b, rng, stage) {
    c.fillStyle = '#e2bd80';
    c.fillRect(0, 0, b.w, b.h);
    blotch(c, b, rng, 90, ['255,226,170', '190,140,80']);
    speck(c, b, rng, 9000, ['rgba(255,238,200,0.5)', 'rgba(150,105,60,0.28)']);
    c.strokeStyle = 'rgba(255,255,255,0.75)';
    c.lineWidth = 5;
    c.beginPath();
    c.roundRect(44, 40, b.w - 88, b.h - 80, 150);
    c.stroke();
    // 走り回った跡：線がところどころ消え、掃いた筋とすり減りが残る
    for (let i = 0; i < 150; i++) {
      const [x, y, a, l] = [rng() * b.w, rng() * b.h, rng() * 0.7 - 0.35, 24 + rng() * 60];
      c.strokeStyle = rng() < 0.6 ? 'rgba(226,189,128,0.5)' : 'rgba(160,112,62,0.16)';
      c.lineWidth = 1 + rng() * 3;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + l * 0.5, y + a * 20 + 5, x + l, y + a * l);
      c.stroke();
    }
    trail(c, b, stage, 'rgba(150,100,50,0.17)', 'rgba(70,95,60,0.5)');
  },
  // 芝生に、先生の歩く小道
  park(c, b, rng, stage) {
    c.fillStyle = '#9ccf74';
    c.fillRect(0, 0, b.w, b.h);
    blotch(c, b, rng, 110, ['214,240,150', '86,150,70']);
    speck(c, b, rng, 12000, ['rgba(235,255,190,0.45)', 'rgba(60,120,50,0.3)']);
    c.lineCap = 'round';
    trail(c, b, stage, '#ead9b2', 'rgba(90,110,70,0.5)');
    const [f] = stage.obstacles.filter((o) => o.jet);
    c.fillStyle = '#ead9b2'; // 噴水のまわりの広場
    c.beginPath();
    c.arc(f.x + f.w / 2 - b.x, f.y + f.h / 2 - b.y, 74, 0, 6.3);
    c.fill();
    c.strokeStyle = 'rgba(190,150,95,0.6)';
    c.lineWidth = 2;
    for (const r of [52, 63, 74]) {
      c.beginPath();
      c.arc(f.x + f.w / 2 - b.x, f.y + f.h / 2 - b.y, r, 0, 6.3);
      c.stroke();
    }
    for (let i = 0; i < 160; i++) { // 小さな花
      const [x, y] = [rng() * b.w, rng() * b.h];
      c.fillStyle = ['#ffffff', '#ffe36b', '#ffb3c7'][i % 3];
      for (let k = 0; k < 5; k++) c.fillRect(x + Math.cos(k * 1.257) * 1.6, y + Math.sin(k * 1.257) * 1.6, 1.4, 1.4);
    }
  },
  // 屋上の床：継ぎ目のある防水の床に、雨のしみ
  rooftop(c, b, rng, stage) {
    c.fillStyle = '#c3cbca';
    c.fillRect(0, 0, b.w, b.h);
    blotch(c, b, rng, 100, ['240,244,240', '120,134,140']);
    speck(c, b, rng, 9000, ['rgba(255,255,255,0.4)', 'rgba(80,92,100,0.25)']);
    c.fillStyle = 'rgba(88,102,112,0.35)';
    for (let x = 114; x < b.w; x += 114) c.fillRect(x, 0, 2, b.h);
    for (let y = 111; y < b.h; y += 111) c.fillRect(0, y, b.w, 2);
    c.strokeStyle = 'rgba(255,255,255,0.7)'; // ボール遊びの枠
    c.lineWidth = 4;
    c.strokeRect(26, 26, b.w - 52, b.h - 52);
    trail(c, b, stage, 'rgba(90,110,120,0.2)', 'rgba(60,85,80,0.5)');
  },
  // プールサイド：明るいタイルに、ぬれた足あと
  pool(c, b, rng, stage) {
    c.fillStyle = '#cfc4ae'; // 目地
    c.fillRect(0, 0, b.w, b.h);
    for (let y = 0; y < b.h; y += 18.5) for (let x = 0; x < b.w; x += 19) {
      c.fillStyle = `hsl(${38 + rng() * 6}, ${46 + rng() * 10}%, ${84 + rng() * 6}%)`;
      c.fillRect(x, y, 18.2, 17.7);
    }
    blotch(c, b, rng, 60, ['255,250,236', '170,190,196']);
    for (const z of stage.zones.filter((q) => q.kind === 'stream')) { // 水路のまわりの、ぬれた色と青い帯
      c.fillStyle = 'rgba(110,160,176,0.35)';
      c.fillRect(z.x - b.x - 20, z.y - b.y - 20, z.w + 40, z.h + 40);
      c.strokeStyle = '#5fb4d4';
      c.lineWidth = 5;
      c.strokeRect(z.x - b.x - 12, z.y - b.y - 12, z.w + 24, z.h + 24);
    }
    trail(c, b, stage, 'rgba(130,160,166,0.22)', 'rgba(70,105,100,0.5)');
  },
  // 板張りの床に、競技の線
  gym(c, b, rng, stage) {
    for (let y = 0, row = 0; y < b.h; y += 11, row++) {
      for (let x = -((row * 53) % 120); x < b.w; x += 120) {
        const l = 66 + rng() * 9;
        c.fillStyle = `hsl(${31 + rng() * 4}, 62%, ${l}%)`;
        c.fillRect(x, y, 119.4, 10.4);
      }
    }
    c.lineWidth = 4;
    c.strokeStyle = '#ffffff';
    c.strokeRect(60, 104, b.w - 200, b.h - 124);
    c.beginPath();
    c.arc(b.w / 2 - 40, 270, 62, 0, 6.3);
    c.moveTo(b.w / 2 - 40, 104);
    c.lineTo(b.w / 2 - 40, b.h - 20);
    c.stroke();
    c.strokeStyle = '#3f7fd0';
    c.strokeRect(130, 150, b.w - 340, b.h - 200);
    c.strokeStyle = '#e0503f';
    for (const x of [60, b.w - 140]) {
      c.beginPath();
      c.arc(x, 270, 96, x < 100 ? -Math.PI / 2 : Math.PI / 2, x < 100 ? Math.PI / 2 : Math.PI * 1.5);
      c.stroke();
    }
    trail(c, b, stage, 'rgba(255,255,255,0.28)', 'rgba(60,95,75,0.55)');
  },
};

// 物の足元にたまる陰を、地面の絵に描き込んでおく（毎コマの計算はいらない）
function footShade(c, b, stage, S) {
  const AWAY = 5000; // 形そのものは画面の外に描き、ぼけた影だけを残す
  c.save();
  c.shadowColor = 'rgba(52,24,34,0.62)';
  c.shadowOffsetX = AWAY * S;
  c.fillStyle = '#000';
  for (const [blur, grow] of [[26, 2], [9, 1]]) {
    c.shadowBlur = blur * S;
    for (const o of [...stage.obstacles, ...stage.zones.filter((z) => z.kind === 'bush' || z.kind === 'mat')]) {
      const [x, y] = [o.x - b.x - grow - AWAY, o.y - b.y - grow];
      c.beginPath();
      if (o.round) c.arc(x + o.w / 2 + grow, y + o.h / 2 + grow, o.w / 2, 0, 6.3);
      else c.roundRect(x, y, o.w + grow * 2, o.h + grow * 2, 6);
      c.fill();
    }
  }
  c.restore();
}

export function groundTexture(stage) {
  const b = stage.bounds;
  const S = 2;
  const cv = document.createElement('canvas');
  cv.width = b.w * S;
  cv.height = b.h * S;
  const c = cv.getContext('2d');
  c.scale(S, S);
  GROUND[stage.id](c, b, createRng(7), stage);
  footShade(c, b, stage, S);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* ---- 場外の景色 ---- */

// 奥に見える建物。どちらを向いているか分かるよう、ステージごとに違う形にする
const BACKDROP = {
  // 校舎：窓は枠と桟とひさし付き。中央に時計と玄関、屋上に手すり、手前に植え込み
  schoolyard(p, cx, t, shiny, leaf) {
    const z = t - 105; // 校舎の正面
    p.push(box('#f0dcb8', [640, 150, 90], [cx, 75, z - 45], undefined, 3), box('#c98a5e', [646, 16, 93], [cx, 8, z - 45]), box('#fbf0d8', [648, 7, 96], [cx, 72, z - 45], undefined, 1), box('#b9573f', [664, 9, 108], [cx, 152, z - 45], undefined, 2));
    for (let i = -10; i <= 10; i++) p.push(tube('#e8edf4', 1.1, 1.1, 18, [cx + i * 31, 165, z - 4], undefined, undefined, 6));
    for (const y of [166, 174]) p.push(box('#e8edf4', [622, 1.6, 1.6], [cx, y, z - 4]));
    for (let i = -6; i <= 6; i++) {
      if (!i) continue;
      const x = cx + i * 44 + Math.sign(i) * 22;
      for (const [k, y] of [40, 108].entries()) {
        p.push(box('#fffaf0', [33, 36, 3], [x, y, z + 0.6], undefined, 0.8), box('#fbf0d8', [37, 3, 7], [x, y - 19, z + 2], undefined, 0.8), box('#d9b98c', [38, 3, 9], [x, y + 20, z + 3], undefined, 0.8));
        shiny.push(box((i * 7 + k * 3) % 5 ? '#6fa9cf' : '#8fc4de', [28, 31, 2], [x, y, z + 1.8]));
        p.push(box('#fffaf0', [1.8, 31, 1.6], [x, y, z + 3.2]), box('#fffaf0', [28, 1.6, 1.6], [x, y + 4, z + 3.2]));
        if ((i + k) % 3 === 0) p.push(box(['#ffe1a8', '#ffd0c8', '#cfe8c8'][Math.abs(i) % 3], [11, 29, 1], [x + (i % 2 ? -8 : 8), y, z + 2.9])); // カーテン
      }
    }
    // 時計のある塔と、玄関
    p.push(box('#f7e8cb', [112, 196, 100], [cx, 98, z - 42], undefined, 3), box('#fbf0d8', [118, 7, 106], [cx, 72, z - 42], undefined, 1), box('#c98a5e', [116, 16, 104], [cx, 8, z - 42]), cone('#b9573f', 90, 48, [cx, 220, z - 42], [0, 45, 0], undefined, 4), ball('#ffd04a', [5, 5, 5], [cx, 247, z - 42], undefined, 12));
    p.push(tube('#8f5a38', 25, 25, 4, [cx, 142, z + 9], [90, 0, 0], undefined, 32), tube('#fffaf0', 22, 22, 4, [cx, 142, z + 10.4], [90, 0, 0], undefined, 32), box('#2b2233', [2.6, 15, 1.4], [cx, 148, z + 13]), box('#2b2233', [11, 2.6, 1.4], [cx + 5, 142, z + 13]));
    for (let i = 0; i < 12; i++) p.push(box('#8f5a38', [1.6, 3.6, 1], [cx + Math.sin(i * 0.5236) * 18.4, 142 + Math.cos(i * 0.5236) * 18.4, z + 12.8], [0, 0, -i * 30]));
    p.push(box('#8f5a38', [58, 58, 3], [cx, 29, z + 9], undefined, 1), box('#b9573f', [78, 6, 30], [cx, 64, z + 20], undefined, 1.5), box('#d9cdbb', [84, 5, 34], [cx, 2, z + 22], undefined, 1));
    for (const k of [-1, 1]) { shiny.push(box('#6fa9cf', [22, 44, 2], [cx + k * 13.5, 29, z + 10.8])); p.push(tube('#fffaf0', 3, 3.6, 60, [cx + k * 33, 33, z + 31])); }
    for (let i = -14; i <= 14; i++) if (Math.abs(i) > 2) leaf.push(...leafy(i % 2 ? '#5fae50' : '#74bd5c', [14, 11, 11], [cx + i * 21, 8, z + 18], 34, 7, 8));
    // 旗のポール（校舎のすぐ前。場外を映すカメラをふさがない位置）
    p.push(tube('#f4f6fa', 1.6, 2.2, 150, [cx - 190, 75, z + 18], undefined, undefined, 8), ball('#ffd04a', [3.6, 3.6, 3.6], [cx - 190, 151, z + 18], undefined, 10), box('#2f8f8a', [44, 28, 1], [cx - 167, 132, z + 18]), starGeometryAt('#ffd04a', 8, [cx - 167, 132, z + 18.6]));
    // 並んだブランコ
    const sx = cx + 215;
    for (const k of [-1, 1]) for (const d of [-1, 1]) p.push(tube('#4f9be6', 2, 2, 62, [sx + k * 42, 29, z + 48 + d * 10], [d * 19, 0, 0], undefined, 8));
    p.push(tube('#4f9be6', 2, 2, 88, [sx, 58, z + 48], [0, 0, 90], undefined, 8));
    for (const k of [-1, 1]) { p.push(box('#f6bd41', [17, 2.6, 8], [sx + k * 20, 15, z + 48], undefined, 1)); for (const q of [-1, 1]) p.push(tube('#9aa3b5', 0.6, 0.6, 43, [sx + k * 20 + q * 7, 36, z + 48], undefined, undefined, 5)); }
  },
  // プールの奥は、体育館の大屋根と、機械室、並んだビーチパラソル
  pool(p, cx, t, shiny, leaf) {
    const z = t - 118;
    p.push(box('#f7ecd6', [430, 118, 80], [cx - 90, 59, z - 40], undefined, 3), box('#5b9fb5', [434, 26, 83], [cx - 90, 13, z - 40]), tube('#4f8fa8', 62, 62, 440, [cx - 90, 100, z - 40], [0, 0, 90], [1, 1, 1], 36));
    for (let i = -4; i <= 4; i++) { p.push(box('#fffaf0', [38, 32, 3], [cx - 90 + i * 46, 78, z + 0.6], undefined, 0.8)); shiny.push(box(i % 3 ? '#7db4d6' : '#9fd0e6', [33, 27, 2], [cx - 90 + i * 46, 78, z + 1.8])); }
    p.push(box('#efe0c2', [150, 84, 70], [cx + 250, 42, z - 34], undefined, 2), box('#d9584a', [160, 8, 80], [cx + 250, 87, z - 34], undefined, 2), box('#6f7f99', [44, 54, 3], [cx + 222, 27, z + 2], undefined, 1));
    for (const [x, r] of [[cx + 282, 13], [cx + 306, 9]]) p.push(tube('#8fc4de', r, r, 40, [x, 20, z + 16], undefined, undefined, 20));
    ['#ef5b50', '#ffd04a', '#4f9be6', '#5fc48a', '#ff9db0'].forEach((c, i) => {
      const x = cx - 380 + i * 190;
      p.push(tube('#fffaf0', 1.6, 1.6, 62, [x, 31, t - 44], undefined, undefined, 8), cone(c, 34, 17, [x, 66, t - 44], undefined, undefined, 10), box('#fffaf0', [38, 4, 14], [x + 30, 12, t - 40], [0, 8, 0], 1.4), box(c, [16, 4, 14], [x + 51, 18, t - 40], [0, 8, 34], 1.4));
      leaf.push(...leafy(i % 2 ? '#5fae50' : '#74bd5c', [20, 16, 14], [x - 40, 12, t - 92], 60, 8, 10));
    });
  },
  // 公園の奥は、色とりどりの家並み
  park(p, cx, t, shiny, leaf) {
    ['#ffd9a0', '#f6b8a4', '#bfe0d0', '#f7ecd6', '#c9d4f0', '#ffe39a', '#e9c3d8'].forEach((c, i) => {
      const [x, h, w] = [cx + (i - 3) * 128, 70 + ((i * 37) % 48), 92];
      const z = t - 170 - (i % 2) * 26;
      const roof = ['#c9553f', '#5b7fb5', '#7a6a9a'][i % 3];
      p.push(box(c, [w, h, 76], [x, h / 2, z], undefined, 3), box('#b9a58e', [w + 3, 8, 79], [x, 4, z]), cone(roof, 76, 44, [x, h + 21, z], [0, 45, 0], undefined, 4), box(roof, [w + 14, 4, 90], [x, h, z], undefined, 1.5), box('#a8674a', [11, 26, 11], [x + 22, h + 30, z - 8], undefined, 1), box('#e8edf4', [14, 4, 14], [x + 22, h + 43, z - 8], undefined, 1));
      for (const k of [-1, 1]) {
        p.push(box('#fffaf0', [24, 28, 3], [x + k * 24, h * 0.62, z + 38], undefined, 0.8), box('#fffaf0', [1.6, 24, 2], [x + k * 24, h * 0.62, z + 41]), box(roof, [6, 28, 2.4], [x + k * 24 + 15, h * 0.62, z + 39], undefined, 0.6), box(roof, [6, 28, 2.4], [x + k * 24 - 15, h * 0.62, z + 39], undefined, 0.6), box('#8f5a38', [26, 5, 6], [x + k * 24, h * 0.62 - 17, z + 41], undefined, 1));
        for (let q = -1; q <= 1; q++) p.push(ball(['#ff7f98', '#ffd84d', '#ffffff'][(i + q + 3) % 3], [4, 3.4, 3.4], [x + k * 24 + q * 8, h * 0.62 - 13, z + 42], undefined, 8));
        shiny.push(box('#7db4d6', [19, 23, 2], [x + k * 24, h * 0.62, z + 39.2]));
      }
      p.push(box('#8f5a3a', [18, 32, 3], [x, 16, z + 38.4], undefined, 1), ball('#ffd04a', [1.5, 1.5, 1.5], [x + 5.6, 15, z + 40.6], undefined, 6), box('#d9cdbb', [26, 3, 14], [x, 1.5, z + 45], undefined, 1));
      leaf.push(...leafy(i % 2 ? '#5fae50' : '#74bd5c', [18, 15, 15], [x + 62, 11, z + 40], 60, 8, 10));
    });
    // 街灯
    for (const k of [-1.5, -0.5, 0.5, 1.5]) {
      const [x, z] = [cx + k * 215, t - 46];
      p.push(tube('#3f5a56', 1.8, 2.8, 86, [x, 43, z], undefined, undefined, 8), tube('#3f5a56', 5, 6, 6, [x, 3, z], undefined, undefined, 10), cone('#3f5a56', 10, 7, [x, 98, z], undefined, undefined, 10));
      shiny.push(ball('#fff3c4', [6.4, 7.6, 6.4], [x, 90, z], undefined, 12));
    }
  },
};

// 旗を連ねたひも。両端の支柱から、たるませて張る
function bunting(p, from, to, high, n, posts = true) {
  const COLORS = ['#ef5b50', '#ffd04a', '#4f9be6', '#ffffff', '#5fc48a'];
  const at = (k) => [from[0] + (to[0] - from[0]) * k, high - Math.sin(k * Math.PI) * 13, from[1] + (to[1] - from[1]) * k];
  const yaw = (-Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI;
  if (posts) for (const [x, z] of [from, to]) p.push(tube('#fff6e4', 1.7, 2.2, high + 3, [x, high / 2, z], undefined, undefined, 8), ball('#ffd04a', [3.2, 3.2, 3.2], [x, high + 3, z], undefined, 8));
  for (let i = 0; i < n; i++) {
    const [x, y, z] = at((i + 0.5) / n);
    p.push(cone(COLORS[i % 5], 6.4, 11, [x, y - 6, z], [180, yaw, 0], [1, 1, 0.1], 4), box('#fff6e4', [Math.hypot(to[0] - from[0], to[1] - from[1]) / n + 0.6, 0.9, 0.9], [x, y, z], [0, yaw, 0]));
  }
}

// 草むら：1株は細い葉6枚。同じ形をまとめて描くので、何百株あっても描画命令は1回
function tufts(spots, colors) {
  const [P, N, C] = [[], [], []];
  for (let i = 0; i < 6; i++) {
    const [a, lean, h] = [i * 1.047 + 0.3, 1.4 + (i % 3), 4.6 + (i % 2) * 2.2];
    const [x, z] = [Math.cos(a), Math.sin(a)];
    for (const [px, py, pz, tone] of [[-z * 0.75, 0, x * 0.75, 0.82], [z * 0.75, 0, -x * 0.75, 0.82], [x * lean, h, z * lean, 1.2]]) {
      P.push(px + x * 0.6, py, pz + z * 0.6);
      N.push(x * 0.3, 1, z * 0.3);
      C.push(tone, tone, tone);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list] of [['position', P], ['normal', N], ['color', C]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
  const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), spots.length);
  const o = new THREE.Object3D();
  const tone = new THREE.Color();
  spots.forEach(([x, z, s], i) => {
    o.position.set(x, -1.5, z);
    o.rotation.y = i * 2.4;
    o.scale.set(s, s * (0.8 + (i % 5) * 0.12), s);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, tone.set(colors[i % colors.length]));
  });
  m.receiveShadow = true;
  m.computeBoundingSphere();
  return m;
}

function outdoors(stage) {
  const { bounds: b } = stage;
  const group = new THREE.Group();
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200), soil('turf', { color: stage.id === 'park' ? '#92cd70' : '#86c266' }));
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(b.x + b.w / 2, -1.5, b.y + b.h / 2);
  grass.receiveShadow = true;
  group.add(grass);

  // 柵。手前側は低くして場内を隠さない
  const p = [];
  const near = []; // 手前の柵。タイトル画面では隠す
  const post = (x, z, h, to = p) => to.push(box('#b98055', [6, h, 6], [x, h / 2, z], undefined, 1.5), ball('#d9a273', [3.4, 2.4, 3.4], [x, h, z], undefined, 8));
  const [l, r, t, bt] = [b.x - 5, b.x + b.w + 5, b.y - 5, b.y + b.h + 5];
  for (let i = 0; i <= 24; i++) { post(l + ((r - l) * i) / 24, t, 26); post(l + ((r - l) * i) / 24, bt, 13, near); }
  for (let i = 1; i < 12; i++) { post(l, t + ((bt - t) * i) / 12, 22); post(r, t + ((bt - t) * i) / 12, 22); }
  const cx = (l + r) / 2;
  const cz = (t + bt) / 2;
  for (const y of [9, 19]) {
    p.push(box('#cf9767', [r - l, 4, 2.5], [cx, y, t], undefined, 1));
    for (const x of [l, r]) p.push(box('#cf9767', [2.5, 4, bt - t], [x, y * 0.85, cz], undefined, 1));
  }
  near.push(box('#cf9767', [r - l, 4, 2.5], [cx, 8, bt], undefined, 1));
  const rail = solid(merge(near), matte());
  group.add(rail);

  const shiny = [];
  const bush = [];
  BACKDROP[stage.id](p, cx, t, shiny, bush);
  bunting(p, [l - 6, t - 78], [cx - 110, t - 78], 66, 22); // 場外の者（柵のすぐ外）を映すカメラの前を横切らないよう、奥へ離す
  bunting(p, [cx + 110, t - 78], [r + 6, t - 78], 66, 22);
  group.add(solid(merge(p), matte()), solid(merge(shiny), gloss({ roughness: 0.12 })));

  // まわりの木と茂み。どちらを向いているか分かるよう、奥は校舎、手前は並木、左右は茂みにする
  const rng = createRng(11);
  const trunk = [];
  const crown = [];
  for (let i = 0; i < 46; i++) {
    const side = i % 2;
    const x = side ? l - 110 - rng() * 330 : r + 110 + rng() * 330;
    const z = t - 160 + rng() * (bt - t + 380);
    const s = 18 + rng() * 26;
    bush.push(...leafy(rng() < 0.5 ? '#569c49' : '#69b255', [s * 1.2, s, s], [x, s * 0.6, z], 90, 9 + s * 0.12, 10));
  }
  for (let i = 0; i < 15; i++) {
    const [x, z] = [l - 60 + ((r - l + 120) * i) / 14, bt + 135 + rng() * 70];
    const s = 34 + rng() * 14;
    trunk.push(tube('#8a5c3b', 8, 11, 60, [x, 30, z]));
    crown.push(...leafy('#5aa64c', [s, s * 1.1, s], [x, 78, z], 190, 11, 10), ...leafy('#74bd5c', [s * 0.6, s * 0.6, s * 0.6], [x - 8, 108, z], 70, 10, 8));
  }
  const front = new THREE.Group(); // 手前の並木（タイトル画面では隠す）
  front.add(solid(merge(crown), foliage()), solid(merge(trunk), matte()));
  const far = solid(merge(bush), foliage());
  far.castShadow = false; // 場外の茂みの影は、場内からほとんど見えないので省く
  group.add(far, front);

  // 柵の外の草むら：柵の根元に多く、離れるほどまばらに
  const spots = [];
  for (let i = 0; i < 2200; i++) {
    const out = 3 + rng() ** 2 * 150;
    const k = rng();
    const edge = i % 4;
    const x = edge < 2 ? l - out + k * (r - l + out * 2) : edge === 2 ? l - out : r + out;
    const z = edge === 0 ? t - out * 0.7 : edge === 1 ? bt + out : t + k * (bt - t);
    spots.push([x, z, 0.8 + rng() * 0.9]);
  }
  const tuft = tufts(spots, stage.id === 'park' ? ['#8fce62', '#74b850', '#a9dc72'] : ['#83c25c', '#69a94b', '#9cd06a']);
  group.add(tuft);

  const { sky, hills } = heavens(group, cx, cz, rng);
  group.add(hills);
  return { group, front, sky, rail, trim: [tuft] };
}

// 遠くの丘と空。ふんわりした雲を浮かべる
function heavens(group, cx, cz, rng) {
  const hills = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    hills.push(ball(i % 2 ? '#8cc77a' : '#7dba74', [420, 120 + (i % 3) * 50, 260], [cx + Math.cos(a) * 1750, -20, cz + Math.sin(a) * 1500], [0, 90 - (a * 180) / Math.PI, 0], 20));
  }
  const clouds = [];
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + rng() * 0.3;
    const [x, y, z, s] = [cx + Math.cos(a) * 1900, 380 + rng() * 420, cz + Math.sin(a) * 1900, 60 + rng() * 50];
    for (const [dx, dy, k] of [[-1.7, -0.1, 0.62], [-0.8, 0.25, 0.95], [0.25, 0.42, 1.1], [1.2, 0.1, 0.85], [2.1, -0.15, 0.5]]) clouds.push(ball('#ffffff', [s * k * 1.15, s * k * 0.72, s * k * 0.7], [x - Math.sin(a) * dx * s, y + dy * s, z + Math.cos(a) * dx * s], [0, 90 - (a * 180) / Math.PI, 0], 10));
  }
  // 雲は霧に沈めず、下側だけ薄い水色にする
  const cloud = new THREE.Mesh(merge(clouds), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false }));
  const { normal: cn, color: cc } = cloud.geometry.attributes;
  const [lit, dim, mixed] = [new THREE.Color('#ffffff'), new THREE.Color('#c3dcec'), new THREE.Color()];
  for (let i = 0; i < cn.count; i++) {
    mixed.lerpColors(dim, lit, Math.min(1, Math.max(0, cn.getY(i) * 0.75 + 0.6)));
    cc.setXYZ(i, mixed.r, mixed.g, mixed.b);
  }
  group.add(cloud);
  const sky = new THREE.SphereGeometry(2600, 24, 32);
  const [low, high] = [new THREE.Color('#dff3f8'), new THREE.Color('#4aa6ea')];
  const tint = [];
  for (let i = 0; i < sky.attributes.position.count; i++) {
    const c = low.clone().lerp(high, Math.min(1, Math.max(0, sky.attributes.position.getY(i) / 1300)));
    tint.push(c.r, c.g, c.b);
  }
  sky.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  const dome = new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, toneMapped: false }));
  dome.position.set(cx, 0, cz);
  group.add(dome);
  return { sky: [dome.material, cloud.material], hills: new THREE.Mesh(merge(hills), matte()) };
}

// 屋上。柵のすぐ外まで床が続き、その先は町並みを見下ろす
function skyline(stage) {
  const { bounds: b } = stage;
  const group = new THREE.Group();
  const front = new THREE.Group();
  const [l, r, t, bt] = [b.x - 5, b.x + b.w + 5, b.y - 5, b.y + b.h + 5];
  const [cx, cz] = [(l + r) / 2, (t + bt) / 2];
  const [EDGE, DROP] = [66, -330]; // 床の端までの距離と、地上の高さ
  const p = [];
  const [w, d] = [r - l + EDGE * 2, bt - t + EDGE * 2];
  p.push(box('#aab4b6', [w, 8, d], [cx, -5.6, cz]), box('#efe0c2', [w - 6, 330, d - 6], [cx, -172, cz])); // 床の続きと、校舎の壁
  // ふちの立ち上がり。場外の者が立つ場所の外側
  for (const s of [-1, 1]) p.push(box('#d9d3c4', [10, 16, d], [cx + s * (w / 2 - 5), 6, cz], undefined, 1.5));
  p.push(box('#d9d3c4', [w, 16, 10], [cx, 6, cz - d / 2 + 5], undefined, 1.5));
  // 場内を囲む金網の柵。手前は低くする
  const near = [];
  const post = (x, z, h, to = p) => to.push(tube('#5f9a86', 2.2, 2.2, h, [x, h / 2, z], undefined, undefined, 8), ball('#5f9a86', [3, 3, 3], [x, h, z], undefined, 8));
  for (let i = 0; i <= 16; i++) { post(l + ((r - l) * i) / 16, t, 30); post(l + ((r - l) * i) / 16, bt, 13, near); }
  for (let i = 1; i < 8; i++) { post(l, t + ((bt - t) * i) / 8, 26); post(r, t + ((bt - t) * i) / 8, 26); }
  for (const y of [8, 18, 28]) {
    p.push(box('#79b39f', [r - l, 1.8, 1.8], [cx, y, t]));
    for (const x of [l, r]) p.push(box('#79b39f', [1.8, 1.8, bt - t], [x, y * 0.88, cz]));
  }
  near.push(box('#79b39f', [r - l, 1.8, 1.8], [cx, 9, bt]));
  const rail = solid(merge(near), matte());
  // 町並み：低い家と、窓の並んだビル。奥ほど高い
  const rng = createRng(17);
  const town = [];
  const shiny = [];
  const walls = ['#f2dcc0', '#e9c8b4', '#cfdde6', '#f6ead2', '#c9d6c4', '#e2cfe0'];
  for (let i = 0; i < 74; i++) {
    const a = (i / 74) * Math.PI * 2 + rng() * 0.06;
    const far = i % 2 ? 860 + rng() * 260 : 1180 + rng() * 420;
    const [x, z] = [cx + Math.cos(a) * far * 1.1, cz + Math.sin(a) * far];
    const [bw, bd, h] = [90 + rng() * 80, 80 + rng() * 60, 190 + rng() * 130 + (i % 2 ? 0 : 70 + rng() * 150)];
    const turn = 90 - (a * 180) / Math.PI;
    town.push(box(walls[i % 6], [bw, h, bd], [x, DROP + h / 2, z], [0, turn, 0], 2), box(['#c9553f', '#5b7fb5', '#7a8a9a'][i % 3], [bw + 6, 7, bd + 6], [x, DROP + h, z], [0, turn, 0], 1.5));
    const [ux, uz] = [Math.sin(a), -Math.cos(a)]; // 建物の横の向き
    for (let q = -1; q <= 1; q++) for (let y = h - 26; y > h - 130; y -= 32) shiny.push(box((i + q + y) % 3 ? '#7fb2d0' : '#ffe6a6', [bw / 5, 16, 3], [x - Math.cos(a) * (bd / 2 + 0.5) + ux * q * (bw / 3.4), DROP + y, z - Math.sin(a) * (bd / 2 + 0.5) + uz * q * (bw / 3.4)], [0, turn, 0]));
  }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200), soil('turf', { color: '#8fbf78' }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(cx, DROP, cz);
  bunting(p, [l - 6, t - 34], [cx - 110, t - 34], 74, 22);
  bunting(p, [cx + 110, t - 34], [r + 6, t - 34], 74, 22);
  const { sky, hills } = heavens(group, cx, cz, rng);
  hills.position.y = -60;
  const houses = solid(merge(town), matte());
  houses.castShadow = false;
  group.add(solid(merge(p), matte()), rail, houses, new THREE.Mesh(merge(shiny), gloss({ roughness: 0.15 })), ground, hills, front);
  return { group, front, sky, rail };
}

// 体育館の中。壁と天井で囲み、空は見えない
function indoors({ bounds: b }) {
  const group = new THREE.Group();
  const front = new THREE.Group(); // 手前の壁（低い位置から映す画面では隠す）
  const GAP = 78; // カメラが出てよい距離（camera.js の MARGIN）より外に壁を置く
  const [l, r, t, bt] = [b.x - GAP, b.x + b.w + GAP, b.y - GAP, b.y + b.h + GAP];
  const [cx, cz, H] = [(l + r) / 2, (t + bt) / 2, 330];
  const plain = (parts, extra) => {
    const m = new THREE.Mesh(merge(parts), matte(extra)); // 壁は影を落とさない（日差しをさえぎって暗くなるため）
    m.receiveShadow = true;
    return m;
  };
  const wall = (len, at, turn) => {
    const place = (x, y, z) => { const a = (turn * Math.PI) / 180; return [at[0] + x * Math.cos(a) + z * Math.sin(a), y, at[1] - x * Math.sin(a) + z * Math.cos(a)]; };
    const p = [box('#f4e6cb', [len, H, 8], place(0, H / 2, -4), [0, turn, 0]), box('#b9794b', [len, 64, 4], place(0, 32, 1), [0, turn, 0]), box('#8f5a38', [len, 5, 7], place(0, 66, 2), [0, turn, 0])];
    for (let x = -len / 2 + 70; x < len / 2 - 40; x += 118) p.push(box('#ffffff', [84, 74, 4], place(x, 210, 1), [0, turn, 0], 1), box('#a9dcf5', [76, 66, 5], place(x, 210, 1.6), [0, turn, 0]), box('#ffffff', [3, 66, 6], place(x, 210, 2), [0, turn, 0]));
    return p;
  };
  // 床の続き
  const floor = [box('#c99058', [r - l, 2, bt - t], [cx, -1.6, cz])];
  const back = wall(r - l, [cx, t], 0);
  // ステージの上の飾りと、時計
  back.push(box('#c4352f', [360, 44, 6], [480, 172, t + 6], undefined, 2), box('#f6bd41', [364, 6, 7], [480, 150, t + 7]), tube('#ffffff', 22, 22, 4, [760, 120, t + 6], [90, 0, 0]), tube('#4b5872', 25, 25, 3, [760, 120, t + 5], [90, 0, 0]), box('#2b2233', [2.4, 15, 2], [760, 126, t + 9]), box('#2b2233', [11, 2.4, 2], [765, 120, t + 9]));
  // 壁ぎわの用具：肋木（ろくぼく）と、応援の幕
  for (const x of [cx - 330, cx + 300, cx + 372]) {
    for (const k of [-1, 0, 1]) back.push(box('#b9794b', [4, 128, 7], [x + k * 30, 64, t + 7], undefined, 1));
    for (let y = 12; y < 126; y += 11) back.push(tube('#e6b678', 1.6, 1.6, 62, [x, y, t + 8], [0, 0, 90], undefined, 8));
  }
  ['#4f9be6', '#f6bd41', '#5fc48a', '#ef5b50'].forEach((c, i) => {
    const x = cx - 410 + i * 270 + (i > 1 ? 30 : 0);
    back.push(box(c, [34, 82, 1.6], [x, 214, t + 9], undefined, 0.6), cone(c, 17, 16, [x, 165, t + 9], [180, 0, 0], [1, 1, 0.06], 4), tube('#8f5a38', 1.6, 1.6, 42, [x, 256, t + 9], [0, 0, 90], undefined, 8), starGeometryAt('#ffffff', 10, [x, 216, t + 10.4]));
  });
  bunting(back, [l + 30, t + 26], [cx - 40, t + 26], 276, 24, false);
  bunting(back, [cx + 40, t + 26], [r - 30, t + 26], 276, 24, false);
  // 左右のバスケットゴール
  const hoops = [l + 14, r - 14].flatMap((x, i) => {
    const k = i ? -1 : 1;
    return [box('#ffffff', [5, 52, 78], [x, 176, cz], undefined, 1.5), box('#e0503f', [5.6, 20, 28], [x + k * 0.6, 168, cz]), box('#ffffff', [6, 15, 22], [x + k * 0.8, 168, cz]), ring('#ff6b3c', 15, 1.8, [x + k * 19, 154, cz], [90, 0, 0]), ring('#ffffff', 11, 0.9, [x + k * 19, 142, cz], [90, 0, 0])];
  });
  const rear = plain(back); // 奥の壁。場外の者を映すカメラが、この裏に回ったら隠す
  rear.userData.z = t + 12;
  group.add(plain(floor), rear, plain([...wall(bt - t, [l, cz], 90), ...wall(bt - t, [r, cz], -90), ...hoops]));
  // 天井の梁と照明
  const roof = [box('#e9d3ab', [r - l, 6, bt - t], [cx, H, cz])];
  for (let x = l + 60; x < r; x += 130) roof.push(box('#c98f5c', [12, 18, bt - t], [x, H - 12, cz], undefined, 2));
  const top = new THREE.Group(); // 天井。見取り図を上から撮るときは外す
  top.add(plain(roof));
  const lamps = [];
  for (let x = l + 125; x < r - 60; x += 130) for (const z of [cz - 130, cz + 130]) lamps.push(tube('#fff6d8', 20, 24, 6, [x, H - 26, z]));
  top.add(new THREE.Mesh(merge(lamps), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
  group.add(top);
  front.add(plain(wall(r - l, [cx, bt], 180)));
  group.add(front);
  return { group, front, rear, roof: top };
}

// 星の飾りを、ほかの部品とまとめられる形にする
const starGeometryAt = (color, r, at) => part(starGeometry(r, 1), color, at);

export const surroundings = (stage) => (stage.id === 'gym' ? indoors(stage) : stage.id === 'rooftop' ? skyline(stage) : outdoors(stage));
