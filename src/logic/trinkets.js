// 小物：気絶・転倒した拍子に、身に着けた物が1つ落ちることがある。落ちた物は、だれでも拾って投げられる。
// 何の形をしているかは表示の側が決める。どれも同じ働きで、だれもが必ず1つ持って始まる（見た目で有利・不利が出ないように）。
// 持ち主は id で表す。落とした小物は、次のラウンドの始まりに持ち主へ戻る。
// world.trinkets の中身 { id, owner, x, y, z, foul, by, dir, left }。foul があれば飛んでいる最中
import { FOULS, TERRAIN, TRINKET as T, TUNE } from './config.js';
import { angleDiff, dist, norm, resolveCollision, wallClear } from './geometry.js';
import { instant, intangible, level, stagger } from './fouls.js';
import { surfaceAt } from './terrain.js';

const settle = (world, t) => {
  t.z = surfaceAt(world.stage, t.x, t.y, t.z).z;
  t.foul = null;
};

// owner の小物が、a のそばに転がる
export function spill(world, a, owner) {
  const way = world.dice() * Math.PI * 2;
  const t = { id: ++world.nextId, owner, x: a.x + Math.cos(way) * T.scatter, y: a.y + Math.sin(way) * T.scatter, z: a.z };
  resolveCollision(world.stage, t, TUNE.radius); // 壁の中や、手の届かない隙間には落ちない
  settle(world, t);
  world.trinkets.push(t);
  world.events.push({ type: 'spill', id: a.id, owner });
}

// 拾える小物のうち、一番近いもの
export function nearTrinket(world, a) {
  let best = null;
  for (const t of world.trinkets) {
    if (!t.foul && dist(a, t) <= (best ? dist(a, best) : T.reach) && level(a, t, TERRAIN.lowReach)) best = t;
  }
  return best;
}

export function pickUp(world, a) {
  const t = nearTrinket(world, a);
  world.trinkets = world.trinkets.filter((o) => o !== t);
  a.holding = t.owner;
  world.events.push({ type: 'pickup', id: a.id, owner: t.owner });
  return true;
}

// 向いている方へ投げる。正面の近くに相手がいれば、その相手を狙う（味方にも当たる）
export function pitch(world, a, foul) {
  const f = FOULS.pitch;
  const look = Math.atan2(a.face.y, a.face.x);
  const target = world.actors
    .filter((o) => o !== a && o.role !== 'out' && !intangible(o) && level(a, o) && dist(a, o) <= f.range
      && Math.abs(angleDiff(Math.atan2(o.y - a.y, o.x - a.x), look)) <= f.halfAngle && wallClear(world.stage, a, o))
    .sort((p, q) => dist(a, p) - dist(a, q))[0];
  if (target) a.face = norm(target.x - a.x, target.y - a.y);
  world.trinkets.push({ id: ++world.nextId, owner: a.holding, x: a.x, y: a.y, z: a.z + T.lift, foul, by: a.id, dir: { ...a.face }, left: f.time });
  a.holding = null;
  instant(world, a, foul);
}

export function stepTrinkets(world, dt) {
  for (const a of world.actors) {
    const down = a.lock?.kind === 'stun' || a.lock?.kind === 'fall';
    if (down && !a.downed && a.lock.left >= T.shake) {
      if (a.holding) { // 手に持っていた物は、必ず落とす
        spill(world, a, a.holding);
        a.holding = null;
      }
      if (!a.bare && world.dice() < T.chance) {
        a.bare = true;
        spill(world, a, a.id);
      }
    }
    a.downed = down;
  }
  const f = FOULS.pitch;
  for (const t of world.trinkets) {
    if (!t.foul) continue;
    t.x += t.dir.x * f.speed * dt;
    t.y += t.dir.y * f.speed * dt;
    const push = resolveCollision(world.stage, t, T.size);
    const foot = { z: t.z - T.lift };
    const hit = world.actors.some((o) => o.id !== t.by && o.role !== 'out' && dist(o, t) < TUNE.radius + T.size + 2 && level(o, foot)
      && stagger(world, o, t.foul, f.stagger));
    if (hit || push.x || push.y || (t.left -= dt) <= 0) settle(world, t); // その場に落ち、また拾える
  }
}
