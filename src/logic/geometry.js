import { TERRAIN } from './config.js';

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export function norm(x, y) {
  const l = Math.hypot(x, y);
  return l > 1e-6 ? { x: x / l, y: y / l } : { x: 0, y: 0 };
}

// 線分 a→b が、pad だけ広げた矩形に最初に当たる位置（0〜1）。当たらなければ null。
export function segRect(a, b, r, pad = 0) {
  let t0 = 0;
  let t1 = 1;
  for (let axis = 0; axis < 2; axis++) {
    const p = axis ? a.y : a.x;
    const d = axis ? b.y - a.y : b.x - a.x;
    const lo = (axis ? r.y : r.x) - pad;
    const hi = (axis ? r.y + r.h : r.x + r.w) + pad;
    if (Math.abs(d) < 1e-9) {
      if (p <= lo || p >= hi) return null;
      continue;
    }
    const u = (lo - p) / d;
    const v = (hi - p) / d;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
    if (t0 >= t1) return null;
  }
  return t0;
}

export function pathClear(stage, a, b, pad) {
  return stage.obstacles.every((o) => segRect(a, b, o, pad) === null);
}

// 手が届くか：背の高い障害物だけがさえぎる
export function wallClear(stage, a, b) {
  return stage.obstacles.every((o) => !o.tall || segRect(a, b, o) === null);
}

// 目に見えるか：背の高い障害物に加えて、茂みも視線を通さない（中にいる者も、その向こうも見えない）
const bushes = new WeakMap(); // 毎ステップ何度も使うので、ステージごとに1度だけ選び出す
export function bushesOf({ zones }) {
  if (!zones) return [];
  if (!bushes.has(zones)) bushes.set(zones, zones.filter((z) => z.kind === 'bush').map((z) => ({ ...z, tall: true })));
  return bushes.get(zones);
}
// 上がっている最中の噴水も、水の幕で視線をさえぎる（gushing は terrain.js の stepStage が更新する）
export const veilsOf = (stage) => (stage.gushing ? [...bushesOf(stage), ...stage.obstacles.filter((o) => o.jet)] : bushesOf(stage));
export function sightClear(stage, a, b) {
  return wallClear(stage, a, b) && veilsOf(stage).every((o) => segRect(a, b, o) === null);
}

// 池を矩形で表す。k で小さめに取れる
export const pondsOf = ({ zones }, k = 1) => (zones ?? []).filter((z) => z.kind === 'pond')
  .map(({ x, y, rx, ry }) => ({ kind: 'pond', x: x - rx * k, y: y - ry * k, w: rx * k * 2, h: ry * k * 2 }));
// ホー先生が入らない水場。流れるプールも含む（AIのキャラは、流れには平気で入る）
export const watersOf = (stage) => [...pondsOf(stage), ...(stage.zones ?? []).filter((z) => z.kind === 'stream')];
export const inRect = (p, o, pad = 0) => p.x >= o.x - pad && p.x <= o.x + o.w + pad && p.y >= o.y - pad && p.y <= o.y + o.h + pad;

// 障害物の上面の高さ。坂（rise）は場所によって変わる。背の高いものには乗れない
export function topAt(o, x, y) {
  if (!o.rise) return o.top ?? (o.tall ? Infinity : 18);
  const { axis, from, to } = o.rise;
  const t = axis === 'x' ? (x - o.x) / o.w : (y - o.y) / o.h;
  return from + (to - from) * clamp(t, 0, 1);
}
export const peakOf = (o) => (o.rise ? Math.max(o.rise.from, o.rise.to) : topAt(o));

// 円を障害物と外枠の外へ押し出す。押し出した向き（法線の和）と、当たった障害物を返す。
export function resolveCollision(stage, c, r) {
  let nx = 0;
  let ny = 0;
  const hit = [];
  for (const o of stage.obstacles) {
    if (c.x < o.x - r || c.x > o.x + o.w + r || c.y < o.y - r || c.y > o.y + o.h + r) continue;
    let px = clamp(c.x, o.x, o.x + o.w);
    let py = clamp(c.y, o.y, o.y + o.h);
    if (o.round) { // 丸い遊具
      const [ox, oy, R] = [o.x + o.w / 2, o.y + o.h / 2, o.w / 2];
      const l = dist(c, { x: ox, y: oy });
      const k = l > R ? R / l : 1;
      px = ox + (c.x - ox) * k;
      py = oy + (c.y - oy) * k;
    }
    if ((c.z ?? 0) + TERRAIN.stepUp >= topAt(o, px, py)) continue; // 上に乗っている、または跳び越えている
    let dx = c.x - px;
    let dy = c.y - py;
    const d = Math.hypot(dx, dy);
    if (d >= r) continue;
    if (d > 1e-6) {
      dx /= d;
      dy /= d;
      c.x = px + dx * r;
      c.y = py + dy * r;
    } else {
      // 中心が内側に入った場合は最も近い辺へ出す
      const gaps = [
        [c.x - o.x, -1, 0], [o.x + o.w - c.x, 1, 0],
        [c.y - o.y, 0, -1], [o.y + o.h - c.y, 0, 1],
      ].sort((p, q) => p[0] - q[0]);
      [, dx, dy] = gaps[0];
      c.x += dx * (gaps[0][0] + r);
      c.y += dy * (gaps[0][0] + r);
    }
    nx += dx;
    ny += dy;
    hit.push(o);
  }
  const b = stage.bounds;
  const x = clamp(c.x, b.x + r, b.x + b.w - r);
  const y = clamp(c.y, b.y + r, b.y + b.h - r);
  nx += Math.sign(x - c.x);
  ny += Math.sign(y - c.y);
  c.x = x;
  c.y = y;
  return { x: nx, y: ny, hit };
}

// 目的地へ直進できなければ、障害物の角を経由する簡易ステアリング。次に向かう点を返す。
// まず角を1つ経由する道を探し、なければ2つ経由する道まで見る。どちらもなければ、近づける角へ向かう。
export function steerPoint(stage, from, to, r) {
  if (pathClear(stage, from, to, r - 1)) return to;
  const b = stage.bounds;
  const m = r + 5;
  const corners = [];
  for (const o of stage.obstacles) {
    for (const x of [o.x - m, o.x + o.w + m]) {
      for (const y of [o.y - m, o.y + o.h + m]) {
        if (x < b.x + r || x > b.x + b.w - r || y < b.y + r || y > b.y + b.h - r) continue;
        const p = { x, y };
        corners.push({ p, rest: dist(p, to), open: pathClear(stage, p, to, r - 1) });
      }
    }
  }
  const near = corners.filter(({ p }) => dist(from, p) >= 6 && pathClear(stage, from, p, r - 1));
  let best = to;
  let bestCost = Infinity;
  const offer = (p, cost) => {
    if (cost >= bestCost) return;
    bestCost = cost;
    best = p;
  };
  for (const { p, rest, open } of near) if (open) offer(p, dist(from, p) + rest);
  if (best !== to) return best;
  const last = corners.filter((c) => c.open);
  for (const { p } of near) {
    for (const c of last) {
      const cost = dist(from, p) + dist(p, c.p) + c.rest;
      if (cost < bestCost && pathClear(stage, p, c.p, r - 1)) offer(p, cost);
    }
  }
  if (best === to) for (const { p, rest } of near) offer(p, dist(from, p) + rest);
  return best;
}
