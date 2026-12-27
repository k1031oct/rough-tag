import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/logic/world.js';
import { canSee } from '../src/logic/referee.js';
import { createRng } from '../src/logic/rng.js';
import { viewOutline } from '../src/view/cone.js';

// 点が扇形 (中心 h, 外周 pts) の中にあるか
function inside(h, pts, p) {
  const side = (a, b) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  for (let i = 1; i < pts.length; i++) {
    const s = [side(h, pts[i - 1]), side(pts[i - 1], pts[i]), side(pts[i], h)];
    if (s.every((v) => v >= 0) || s.every((v) => v <= 0)) return true;
  }
  return false;
}

test('描画する視界の形は、ロジックの判定範囲と一致する', () => {
  const w = createWorld({ seed: 1 });
  const rng = createRng(42);
  const b = w.stage.bounds;
  const free = (p, r) => w.stage.obstacles.every((o) => p.x < o.x - r || p.x > o.x + o.w + r || p.y < o.y - r || p.y > o.y + o.h + r);
  const spot = (r) => { for (;;) { const p = { x: b.x + r + rng() * (b.w - 2 * r), y: b.y + r + rng() * (b.h - 2 * r) }; if (free(p, r)) return p; } };
  let n = 0;
  let seen = 0;
  let wrong = 0;
  for (let k = 0; k < 150; k++) {
    Object.assign(w.referee, spot(13), { view: rng() * Math.PI * 2 });
    const pts = viewOutline(w);
    assert.ok(pts.length < 160);
    for (let i = 0; i < 200; i++) {
      const p = spot(0);
      const real = canSee(w, p);
      n++;
      seen += real;
      wrong += real !== inside(w.referee, pts, p);
    }
  }
  assert.ok(seen > n * 0.05);
  // 円弧を折れ線で近似するぶんの差だけを許す
  assert.ok(wrong / n < 0.001, `不一致 ${wrong}/${n}`);
});
