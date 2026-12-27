// 単純な状態遷移のAI。state: chase / wander / flee
import { SPEC, TUNE } from './config.js';
import { clamp, dist, norm, pathClear, sightClear, steerPoint } from './geometry.js';
import { canFoul } from './fouls.js';
import { canSee } from './referee.js';

const THINK = 0.18;

export function createBrain(personality) {
  return { ...personality, state: 'wander', think: 0, targetId: null, input: { x: 0, y: 0 } };
}

export function aiInput(world, a, dt) {
  const b = a.brain;
  b.think -= dt;
  if (b.think > 0) return { ...b.input, punch: false, slide: false };
  b.think = THINK * (0.8 + world.rng() * 0.4);
  b.input = a.role === 'oni' ? chase(world, a, b) : run(world, a, b);
  return b.input;
}

function chase(world, a, b) {
  b.state = 'chase';
  let target = null;
  let best = Infinity;
  for (const o of world.actors) {
    if (o.role !== 'runner' || (o.id === world.lastOniId && world.noTagBack > 0)) continue;
    const cost = dist(a, o) - (o.id === b.targetId ? 60 : 0) - (o.lock ? 80 : 0);
    if (cost < best) {
      best = cost;
      target = o;
    }
  }
  if (!target) return { x: 0, y: 0, dash: false };
  b.targetId = target.id;
  const p = steerPoint(world.stage, a, target, TUNE.radius);
  const d = dist(a, target);
  return { ...norm(p.x - a.x, p.y - a.y), dash: d < 160 && (a.stamina > 60 || (a.dashing && a.stamina > 5)) };
}

const DIRS = Array.from({ length: 16 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 8), y: Math.sin((i * Math.PI) / 8) }));

function run(world, a, b) {
  const oni = world.actors.find((o) => o.role === 'oni');
  const d = dist(a, oni);
  b.state = d < 260 ? 'flee' : 'wander';
  const area = world.stage.bounds;
  let dir = DIRS[0];
  let best = -Infinity;
  for (const c of DIRS) {
    let s = (c.x * b.input.x + c.y * b.input.y) * 0.15 + world.rng() * 0.08;
    // 少し先と、その先の2点で評価する。壁に向かう方向は実際に進める位置で測るので得点が伸びない
    for (const reach of [60, 150]) {
      const p = {
        x: clamp(a.x + c.x * reach, area.x + TUNE.radius, area.x + area.w - TUNE.radius),
        y: clamp(a.y + c.y * reach, area.y + TUNE.radius, area.y + area.h - TUNE.radius),
      };
      const edge = Math.min(p.x - area.x, area.x + area.w - p.x, p.y - area.y, area.y + area.h - p.y);
      s -= clamp((80 - edge) / 80, 0, 1) * 0.35;
      if (!pathClear(world.stage, a, p, TUNE.radius - 1)) s -= reach < 100 ? 0.8 : 0.3;
      if (b.state === 'flee') {
        // 途中で鬼に最も近づく距離も見て、鬼の脇へ突っ込むのを避ける
        const mid = { x: (a.x + p.x) / 2, y: (a.y + p.y) / 2 };
        s += Math.min(dist(p, oni) - d, 1.5 * (dist(mid, oni) - d) + 30) / reach * 0.8;
        if (!sightClear(world.stage, p, oni)) s += 0.15;
      }
    }
    if (s > best) {
      best = s;
      dir = c;
    }
  }
  const lazy = b.state === 'wander' && a.stamina < 80;
  const input = {
    x: lazy ? 0 : dir.x,
    y: lazy ? 0 : dir.y,
    dash: d < 130 && !oni.lock && (a.stamina > SPEC.punch.stamina + 10 || d < 60),
    punch: false,
    slide: false,
  };
  // 犯則判断：ホー先生に見られている間は、慎重な性格ほど我慢する
  if (!oni.lock && oni.guard <= 0 && d < 120) {
    const will = b.aggression * (canSee(world, a) ? 1 - b.caution : 1);
    if (d < TUNE.punchRange && canFoul(world, a, 'punch')) input.punch = world.rng() < will;
    else if (d > 45 && canFoul(world, a, 'slide') && pathClear(world.stage, a, oni, TUNE.radius) && world.rng() < will * 0.35) {
      Object.assign(input, norm(oni.x - a.x, oni.y - a.y), { slide: true }); // 正面から転ばせに行く
    } else if (canFoul(world, a, 'slide') && world.rng() < will * 0.5
      && pathClear(world.stage, a, { x: a.x + dir.x * 170, y: a.y + dir.y * 170 }, TUNE.radius)) {
      input.slide = true; // 逃げる向きに滑って距離をかせぐ
    }
  }
  return input;
}
