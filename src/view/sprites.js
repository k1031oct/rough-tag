// ドット絵をコードで描き起こす（画像素材なし）。1体 30x34 ドット、足元は (15, 32)。
export const SPRITE = { w: 30, h: 34, footX: 15, footY: 32 };
const INK = '#2b2233';

function grid() {
  const px = new Map();
  const g = {
    set(x, y, c) { if (x >= 0 && y >= 0 && x < SPRITE.w && y < SPRITE.h) px.set(y * SPRITE.w + x, c); },
    rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) g.set(x + i, y + j, c); },
    ell(cx, cy, rx, ry, c) {
      for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
        for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
          if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.02) g.set(x, y, c);
        }
      }
    },
    rows(x, y, lines, c) { lines.forEach((l, j) => [...l].forEach((ch, i) => { if (ch !== '.') g.set(x + i, y + j, c); })); },
    outline() {
      for (const k of [...px.keys()]) {
        const x = k % SPRITE.w;
        const y = (k - x) / SPRITE.w;
        for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (!px.has((y + j) * SPRITE.w + x + i)) g.set(x + i, y + j, INK);
        }
      }
    },
    canvas() {
      const cv = document.createElement('canvas');
      cv.width = SPRITE.w;
      cv.height = SPRITE.h;
      const c = cv.getContext('2d');
      for (const [k, col] of px) {
        c.fillStyle = col;
        c.fillRect(k % SPRITE.w, Math.floor(k / SPRITE.w), 1, 1);
      }
      return cv;
    },
  };
  return g;
}

// 向きは右。back は輪郭線より前に描く後ろの部品、front は顔より前の部品。
const LOOKS = {
  dogu: {
    body: '#8a5a3a', head: '#8a5a3a', belly: '#c79a6b', feet: '#e6b08c',
    back(g) { g.ell(5, 24, 3, 3, '#e6b08c'); g.ell(25, 24, 3, 3, '#e6b08c'); },
    front(g) {
      g.ell(20, 18, 3, 2, '#e6b08c'); g.rect(22, 17, 2, 1, INK);
      g.rect(18, 21, 3, 2, '#ffffff'); g.rect(19, 21, 1, 2, '#cfd3e0');
      g.rect(8, 7, 15, 3, '#e8b430'); g.rect(10, 5, 11, 2, '#e8b430'); g.rect(17, 5, 4, 4, '#fff7c2');
    },
  },
  pyoko: {
    body: '#fbf7f2', head: '#fbf7f2', belly: '#ffffff', feet: '#e9dfe2',
    back(g) {
      g.ell(10, 6, 2, 5, '#fbf7f2'); g.ell(18, 6, 2, 5, '#fbf7f2');
      g.rect(10, 3, 1, 5, '#f3a7b5'); g.rect(18, 3, 1, 5, '#f3a7b5');
      g.rect(2, 22, 6, 3, '#d8343f'); g.rect(1, 24, 4, 2, '#d8343f');
    },
    front(g) { g.rect(8, 22, 14, 3, '#d8343f'); g.rect(8, 24, 14, 1, '#a92431'); g.rect(21, 18, 1, 1, '#f08a9b'); },
  },
  tanukeru: {
    body: '#c98f35', head: '#c98f35', belly: '#fff6e3', feet: '#6b4a22',
    back(g) {
      g.ell(4, 25, 4, 4, '#c98f35'); g.rect(1, 24, 2, 5, '#6b4a22');
      g.ell(8, 8, 2, 2, '#6b4a22'); g.ell(22, 8, 2, 2, '#6b4a22');
    },
    front(g) {
      g.ell(12, 17, 2, 2, '#6b4a22'); g.ell(20, 17, 2, 2, '#6b4a22'); g.ell(17, 20, 3, 1, '#fff6e3');
      g.ell(15, 5, 6, 2, '#4faa46'); g.rect(10, 5, 11, 1, '#2f7a35'); g.rect(20, 3, 3, 2, '#4faa46');
    },
  },
  hariki: {
    body: '#f1ddb4', head: '#f1ddb4', belly: '#fff1d2', feet: '#c89a66',
    back(g) {
      g.ell(12, 14, 10, 9, '#5a3823'); g.ell(10, 24, 6, 5, '#5a3823');
      for (const [x, y] of [[3, 5], [8, 2], [14, 2], [20, 3], [0, 10], [0, 16], [2, 21], [2, 27]]) g.rect(x, y, 3, 3, '#5a3823');
      for (const [x, y] of [[6, 7], [10, 5], [16, 5], [4, 13], [5, 19]]) g.rect(x, y, 1, 2, '#8d6240');
    },
    headAt: [17, 16, 7, 6],
    front(g) { g.rect(24, 17, 2, 2, INK); },
  },
  puko: {
    body: '#33303f', head: '#33303f', belly: '#4b475b', feet: '#22202c',
    back(g) {
      g.ell(4, 14, 4, 8, '#33303f'); g.ell(6, 6, 5, 4, '#33303f'); g.rect(3, 5, 3, 14, '#ffffff'); g.rect(4, 4, 5, 3, '#ffffff'); g.rect(4, 19, 2, 1, '#ffffff');
      g.ell(10, 8, 2, 2, '#33303f'); g.ell(21, 8, 2, 2, '#33303f');
    },
    front(g) { g.rect(15, 7, 3, 6, '#ffffff'); g.ell(18, 19, 3, 2, '#d9d3e6'); g.rect(20, 18, 2, 1, INK); },
  },
  kuroe: {
    body: '#232637', head: '#232637', belly: '#343a56', feet: '#e8a92c',
    back(g) {
      g.rows(1, 23, ['####....', '.#####..', '#######.', '.#####..'], '#232637');
      g.ell(6, 23, 2, 5, '#3d4569'); g.ell(24, 23, 2, 5, '#3d4569');
      g.rect(12, 4, 2, 4, '#232637'); g.rect(15, 3, 2, 5, '#232637');
    },
    front(g) {
      g.rect(22, 16, 6, 2, '#f4bf2f'); g.rect(22, 18, 4, 1, '#d99a1c');
      g.rect(10, 22, 11, 2, '#ffffff'); g.rect(12, 24, 2, 1, '#ffffff'); g.rect(17, 24, 2, 1, '#ffffff');
    },
  },
  hoo: {
    body: '#2f6b4f', head: '#2f6b4f', belly: '#cfe0c0', feet: '#e8a92c',
    back(g) {
      g.rows(5, 3, ['##...', '###..', '####.', '#####'], '#2f6b4f'); g.rows(20, 3, ['...##', '..###', '.####', '#####'], '#2f6b4f');
      g.ell(6, 23, 2, 5, '#214d39'); g.ell(24, 23, 2, 5, '#214d39');
    },
    front(g) {
      g.ell(11, 15, 4, 4, '#20352b'); g.ell(20, 15, 4, 4, '#20352b'); g.ell(11, 15, 3, 3, '#fff3a6'); g.ell(20, 15, 3, 3, '#fff3a6');
      g.rect(12, 14, 2, 3, INK); g.rect(21, 14, 2, 3, INK); g.rect(15, 19, 2, 3, '#e8a92c');
    },
    noFace: true,
  },
};

const DARK_FACE = new Set(['puko', 'kuroe', 'tanukeru']);

function face(g, id, mood) {
  const L = 12;
  const R = 19;
  const y = 15;
  const white = DARK_FACE.has(id);
  const ink = white && mood === 'dizzy' ? '#ffffff' : INK;
  if (mood === 'dizzy') { // 目が×
    for (const x of [L, R]) g.rows(x - 1, y, ['#.#', '.#.', '#.#'], ink);
    return;
  }
  for (const x of [L, R]) {
    if (white) g.rect(x - 1, y - 1, 3, 4, '#ffffff');
    g.rect(x, y, 2, 3, INK);
    if (mood === 'foul') { // 半目
      g.rect(x - 1, y - 1, 4, 2, white ? '#6b6488' : LOOKS[id].head);
      g.rect(x - 1, y, 4, 1, INK);
    } else g.set(x, y, '#ffffff');
  }
  if (mood === 'foul' && id !== 'kuroe') { // ニヤリ
    g.rect(14, 20, 5, 1, white ? '#ffffff' : INK);
    g.set(19, 19, white ? '#ffffff' : INK);
  }
}

function draw(id, mood, frame) {
  const s = LOOKS[id];
  const g = grid();
  s.back(g);
  g.ell(15, 25, 6, 5, s.body);
  g.ell(16, 26, 3, 4, s.belly);
  const [l, r] = frame === 0 ? [31, 31] : frame === 1 ? [30, 32] : [32, 30];
  g.rect(9, l - 1, 5, 2, s.feet);
  g.rect(16, r - 1, 5, 2, s.feet);
  g.ell(...(s.headAt ?? [15, 14, 9, 8]), s.head);
  s.front(g);
  if (!s.noFace) face(g, id, mood);
  g.outline();
  return g.canvas();
}

const cache = new Map();
export function sprite(id, mood = 'normal', frame = 0) {
  const key = `${id}/${mood}/${frame}`;
  if (!cache.has(key)) cache.set(key, draw(id, mood, frame));
  return cache.get(key);
}
