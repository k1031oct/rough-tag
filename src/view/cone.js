// ホー先生の視界の形を求める。ロジックの canSee と同じ条件（距離・角度・背の高い障害物）で光線を切る。
import { REFEREE } from '../logic/config.js';
import { angleDiff, segRect, veilsOf } from '../logic/geometry.js';

const STEPS = 64;
const EPS = 1e-4;

// 視線をさえぎるもの：背の高い障害物、茂み、上がっている噴水
const blockers = (world) => [...world.stage.obstacles.filter((o) => o.tall), ...veilsOf(world.stage)];

// 視界の外周の点を角度順に返す。障害物の角の前後にも光線を足し、輪郭がずれないようにする。
export function viewOutline(world) {
  const h = world.referee;
  const half = REFEREE.viewHalfAngle;
  const offsets = [];
  for (let i = 0; i <= STEPS; i++) offsets.push((i / STEPS) * 2 * half - half);
  const { bounds: b } = world.stage;
  const corners = (r) => [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]];
  for (const r of [b, ...blockers(world)]) {
    for (const [x, y] of corners(r)) {
      const d = angleDiff(Math.atan2(y - h.y, x - h.x), h.view);
      for (const e of [d - EPS, d + EPS]) if (Math.abs(e) < half) offsets.push(e);
    }
  }
  return offsets.sort((p, q) => p - q).map((o) => cast(world, h.view + o));
}

function cast(world, angle) {
  const h = world.referee;
  const dx = Math.cos(angle) * REFEREE.viewRange;
  const dy = Math.sin(angle) * REFEREE.viewRange;
  const b = world.stage.bounds;
  let t = 1;
  if (dx > 0) t = Math.min(t, (b.x + b.w - h.x) / dx);
  if (dx < 0) t = Math.min(t, (b.x - h.x) / dx);
  if (dy > 0) t = Math.min(t, (b.y + b.h - h.y) / dy);
  if (dy < 0) t = Math.min(t, (b.y - h.y) / dy);
  const far = { x: h.x + dx, y: h.y + dy };
  for (const o of blockers(world)) t = Math.min(t, segRect(h, far, o) ?? 1);
  return { x: h.x + dx * t, y: h.y + dy * t };
}
