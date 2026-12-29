// 題名のロゴ。紙をはさみで切ったような文字を、線の並びから SVG で組み立てる。
// 書体に頼らないので、どの端末でも同じ形になる。「o」は顔になっていて、悪だくみの間だけ悪い顔に替わる。
const INK = '#2b2233';
const YELLOW = '#ffe14d';
const RED = '#e0303d';

// 線：[太さ, x, y, x, y, ...]。文字は 100×100 の枠に置く（y は下向き）。wide: 次の文字までの幅
const GLYPHS = {
  r: { wide: 66, lines: [[23, 15, 27, 18, 102], [21, 18, 54, 38, 38, 62, 37]] },
  u: { wide: 86, lines: [[22, 13, 28, 16, 74, 32, 91, 66, 82], [23, 69, 25, 71, 103]] },
  g: { wide: 88, lines: [[21, 70, 38, 34, 35, 14, 56, 24, 84, 68, 76], [23, 71, 26, 69, 104, 48, 122, 10, 114]] },
  h: { wide: 88, lines: [[24, 14, -8, 18, 102], [22, 20, 56, 44, 38, 65, 48, 69, 103]] },
  R: { wide: 88, lines: [[25, 14, -2, 17, 103], [22, 12, 9, 56, 11, 69, 32, 54, 55, 16, 58], [24, 42, 54, 77, 103]] },
  U: { wide: 98, lines: [[25, 12, -4, 15, 68, 34, 92, 64, 89, 80, 66, 83, -5]] },
  G: { wide: 100, lines: [[24, 86, 14, 44, 7, 14, 32, 14, 70, 40, 94, 82, 87, 82, 53, 50, 55]] },
  H: { wide: 96, lines: [[25, 13, -4, 16, 104], [25, 78, -6, 80, 102], [22, 16, 53, 78, 47]] },
  T: { wide: 88, lines: [[25, -2, 12, 94, 5], [26, 46, 10, 49, 104]] },
  a: { wide: 90, lines: [[21, 70, 40, 34, 36, 13, 60, 25, 90, 68, 80], [23, 71, 28, 74, 104]] },
  鬼: { wide: 112, lines: [[13, 50, 0, 44, 16], [12, 17, 13, 21, 66], [12, 12, 18, 88, 15, 82, 66], [10, 50, 17, 50, 62], [10, 20, 40, 82, 38], [12, 19, 62, 84, 61], [13, 39, 62, 34, 84, 4, 106], [13, 57, 62, 57, 94, 68, 105, 112, 103], [8, 82, 66, 74, 81], [8, 71, 82, 94, 80], [8, 87, 71, 98, 89]] },
  こ: { wide: 102, lines: [[19, 14, 18, 48, 13, 86, 21], [20, 19, 56, 17, 82, 42, 96, 92, 90]] },
  ご: { wide: 112, lines: [[19, 10, 20, 44, 16, 78, 24], [20, 17, 57, 15, 83, 40, 97, 92, 90], [11, 84, -8, 93, 12], [11, 101, -14, 110, 5]] },
  っ: { wide: 98, lines: [[19, 4, 54, 48, 40, 82, 50, 86, 74, 64, 94, 30, 101]] },
};
// 顔になる文字の輪郭
const FACES = {
  o: { wide: 104, at: [51, 64], size: 1, edge: [50, 24, 84, 31, 100, 62, 86, 95, 49, 105, 14, 97, 0, 64, 15, 34] },
  O: { wide: 112, at: [54, 50], size: 1.16, edge: [52, -8, 92, 6, 109, 49, 95, 92, 53, 108, 12, 95, -2, 51, 11, 10] },
};

const round = (n) => Math.round(n * 10) / 10;
// 折れ線に太さを付けた多角形。先へ行くほど少し細くし、端は斜めに切る
export function cut([width, ...xy]) {
  const pts = [];
  for (let i = 0; i < xy.length; i += 2) pts.push([xy[i], xy[i + 1]]);
  const unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const last = pts.length - 1;
  const sides = [[], []];
  pts.forEach((p, i) => {
    const into = unit(pts[Math.max(0, i - 1)], pts[Math.max(1, i)]);
    const out = unit(pts[Math.min(last - 1, i)], pts[Math.min(last, i + 1)]);
    const n = [-(into[1] + out[1]), into[0] + out[0]];
    const l = Math.hypot(...n);
    const w = (width / 2) * (1.08 - 0.16 * (i / last)) * Math.min(1.5, 2 / l); // 曲がり角は外へ張り出させる
    const slant = i === 0 ? 0.12 : i === last ? -0.12 : 0;
    [1, -1].forEach((k, s) => sides[s].push([p[0] + (n[0] / l) * w * k + out[0] * width * slant * k, p[1] + (n[1] / l) * w * k + out[1] * width * slant * k]));
  });
  return poly([...sides[0], ...sides[1].reverse()].flat());
}
const poly = (xy) => `M${xy.map(round).join(' ')}Z`;
const outline = (ch) => (FACES[ch] ? poly(FACES[ch].edge) : GLYPHS[ch].lines.map(cut).join(''));

const face = ({ at: [x, y], size }) => `<g transform="translate(${x} ${y}) scale(${size})" fill="${INK}">
<g class="calm"><path d="M-27-6h15v7h-15zM12-6h15v7h-15zM-5 13h10v9h-10z"/><path fill="#ff9d5c" d="M-37 8h12v7h-12zM25 8h12v7h-12z"/></g>
<g class="sly"><path d="M-40-23L-5-7L-9 1L-41-12ZM40-23L5-7L9 1L41-12Z"/><path fill="#fff" d="M-36-9L-11 1L-18 11L-32 8ZM36-9L11 1L18 11L32 8Z"/><path d="M-25-4L-15 0L-18 8L-25 7ZM25-4L15 0L18 8L25 7Z"/><path d="M-27 16L2 21L32 9L22 32L-6 36Z"/><path fill="#fff" d="M-19 21L2 25L23 18L17 27L-5 30Z"/></g></g>`;

// 1文字ずつの傾きと上下のずれ。そろえすぎない
const TILT = [-5, 4, -3, 5, -4];
const DROP = [3, -4, 4, -3, 5];

function row(text, fill, { x: left, y, scale, from }) {
  let x = left;
  return [...text].map((ch, i) => {
    const { wide } = GLYPHS[ch] ?? FACES[ch];
    const d = outline(ch);
    const at = `translate(${round(x)} ${round(y + DROP[i] * scale)}) scale(${scale}) rotate(${TILT[i]} 50 50)`;
    x += wide * scale;
    // 鬼の字には角を生やす
    const horns = ch === '鬼' ? '<path d="M12 8L8-24L34 7ZM66 6L94-26L88 8Z"/>' : '';
    return { at, d, horns, fill, delay: from + i, face: FACES[ch] };
  });
}

// lines: 上の段（黄色）と下の段（白）
export function logoSvg([top, bottom]) {
  const wide = (text) => [...text].reduce((n, ch) => n + (GLYPHS[ch] ?? FACES[ch]).wide, 0);
  const W = 520;
  const scales = [Math.min(1.12, 440 / wide(top)), Math.min(1.3, (W - 14) / wide(bottom))];
  const second = 42 + 104 * scales[0];
  const all = [
    ...row(top, YELLOW, { x: 14, y: 22, scale: scales[0], from: 0 }),
    ...row(bottom, '#fff', { x: 14, y: second + 20, scale: scales[1], from: top.length }),
  ];
  const H = round(second + 20 + (bottom.includes('g') ? 136 : 118) * scales[1] + 8); // g は下へはみ出す
  // 奥から、縁取り → 赤い影 → 文字。1文字ずつ叩きつけられるように現れる
  const layer = (draw) => all.map((g) => `<g transform="${g.at}"><g class="ch" style="--i:${g.delay}">${draw(g)}</g></g>`).join('');
  return `<svg preserveAspectRatio="xMinYMid" viewBox="-8 -12 ${W + 20} ${H + 16}" aria-hidden="true">
<g fill="${INK}" stroke="${INK}" stroke-width="24" stroke-linejoin="miter" stroke-miterlimit="2">${layer((g) => `<path d="${g.d}"/><path d="${g.d}" transform="translate(5 8)"/>${g.horns}`)}</g>
<g fill="${RED}">${layer((g) => `<path d="${g.d}" transform="translate(5 8)"/>${g.horns}`)}</g>
<g>${layer((g) => `<path fill="${g.fill}" d="${g.d}"/>${g.face ? face(g.face) : ''}`)}</g></svg>`;
}
export const drawable = (text) => [...text].every((ch) => ch in GLYPHS || ch in FACES);
