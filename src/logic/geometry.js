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

export function sightClear(stage, a, b) {
  return stage.obstacles.every((o) => !o.tall || segRect(a, b, o) === null);
}

// 円を障害物と外枠の外へ押し出す。押し出した向き（法線の和）を返す。
export function resolveCollision(stage, c, r) {
  let nx = 0;
  let ny = 0;
  for (const o of stage.obstacles) {
    if (c.x < o.x - r || c.x > o.x + o.w + r || c.y < o.y - r || c.y > o.y + o.h + r) continue;
    const px = clamp(c.x, o.x, o.x + o.w);
    const py = clamp(c.y, o.y, o.y + o.h);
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
  }
  const b = stage.bounds;
  const x = clamp(c.x, b.x + r, b.x + b.w - r);
  const y = clamp(c.y, b.y + r, b.y + b.h - r);
  nx += Math.sign(x - c.x);
  ny += Math.sign(y - c.y);
  c.x = x;
  c.y = y;
  return { x: nx, y: ny };
}

// 目的地へ直進できなければ、見えている障害物の角を1つ経由する簡易ステアリング。
export function steerPoint(stage, from, to, r) {
  if (pathClear(stage, from, to, r - 1)) return to;
  const b = stage.bounds;
  let best = to;
  let bestCost = Infinity;
  const m = r + 5;
  for (const o of stage.obstacles) {
    for (const x of [o.x - m, o.x + o.w + m]) {
      for (const y of [o.y - m, o.y + o.h + m]) {
        const p = { x, y };
        if (x < b.x + r || x > b.x + b.w - r || y < b.y + r || y > b.y + b.h - r) continue;
        if (dist(from, p) < 6 || !pathClear(stage, from, p, r - 1)) continue;
        const cost = dist(from, p) + dist(p, to) + (pathClear(stage, p, to, r - 1) ? 0 : 200);
        if (cost < bestCost) {
          bestCost = cost;
          best = p;
        }
      }
    }
  }
  return best;
}
