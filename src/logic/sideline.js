// 場外：捕まって抜けた者は、奥の柵の外から、紙玉と黒板消しを交互に投げ込める。プレイヤーもAIも同じ仕組み。
// 放物線で飛び、落ちる場所は投げた時に決まる（床に影が出るので、向きを変えればよけられる）。
// 歯止め：回数、待ち時間、当たった相手がしばらく次を受けないこと。効果は一瞬のよろけとふらつきだけで、成績にも数えない。
// 投げ込みも反則で、先生に見られれば悪名が付く。退場ペナルティの間は投げられない。
import { LOBS, SIDELINE as S, TUNE } from './config.js';
import { angleDiff, clamp, dist, norm } from './geometry.js';
import { getOni, instant, intangible, stagger, stopMotion, succeed, useFoul, canFoul } from './fouls.js';
import { canSee, clearMark } from './referee.js';
import { concealed } from './terrain.js';
import { spill } from './trinkets.js';

// 捕まった者を場外へ出す
export function sendOut(world, a) {
  const b = world.stage.bounds;
  stopMotion(world, a);
  if (a.holding) spill(world, a, a.holding);
  const seat = world.actors.filter((o) => o.role === 'out').length;
  Object.assign(a, {
    role: 'out', lock: null, holding: null, emote: 0, gesture: null, lured: null, toss: null, trial: null,
    x: b.x + b.w / 2 + (seat - 2) * S.seat, y: b.y - S.gap, z: 0, vz: 0, top: 0, air: false, climbing: false, zone: null, hiding: 0,
    vel: { x: 0, y: 0 }, face: { x: 0, y: 1 }, moving: false, dashing: false, blind: 0, wobble: 0, lobs: S.max,
  });
  a.cooldown.lob = S.wait;
  if (a.brain) a.brain.think = Math.max(a.brain.think, S.wait + world.dice() * S.think);
  if (world.referee.markedId === a.id) clearMark(world);
}

export const canLob = (a) => a.lobs > 0;
// 次に投げる物
export const lobKind = (a) => ((S.max - a.lobs) % 2 ? 'eraser' : 'paper');

// いま投げると、どこに落ちるか。向いている方に一番近い相手の、走る先を狙う
export function aimLob(world, a) {
  const b = world.stage.bounds;
  const look = Math.atan2(a.face.y, a.face.x);
  const off = (o) => Math.abs(angleDiff(Math.atan2(o.y - a.y, o.x - a.x), look));
  const target = world.actors.filter((o) => o.role !== 'out' && !intangible(o) && off(o) <= S.aim).sort((p, q) => off(p) - off(q))[0] ?? null;
  const to = target ?? { x: a.x + a.face.x * S.blank, y: a.y + a.face.y * S.blank };
  const time = S.air + dist(a, to) / S.pace;
  const ahead = target && !target.lock ? time * S.lead : 0;
  return {
    target, time,
    x: clamp(to.x + (target?.vel.x ?? 0) * ahead, b.x + TUNE.radius, b.x + b.w - TUNE.radius),
    y: clamp(to.y + (target?.vel.y ?? 0) * ahead, b.y + TUNE.radius, b.y + b.h - TUNE.radius),
  };
}

export function lob(world, a, foul) {
  const { x, y, time } = aimLob(world, a);
  const miss = () => (a.brain ? (world.dice() * 2 - 1) * S.miss : 0);
  world.lobs.push({ id: ++world.nextId, kind: lobKind(a), from: { x: a.x, y: a.y }, x: x + miss(), y: y + miss(), time, left: time, foul });
  a.lobs -= 1;
  instant(world, a, foul);
}

// 場外の1体を進める。input は world.js の step と同じ形
export function stepSideline(world, a, input, dt) {
  a.moving = false;
  a.stamina = Math.min(100, a.stamina + TUNE.staminaRegenIdle * a.perks.regen * dt);
  if (a.lock || world.phase !== 'play') return;
  if (a.brain) {
    think(world, a, dt);
    return;
  }
  const b = world.stage.bounds;
  a.moving = Math.abs(input.x) > 0.01;
  a.x = clamp(a.x + clamp(input.x, -1, 1) * S.speed * dt, b.x + TUNE.radius, b.x + b.w - TUNE.radius);
  a.face = input.aim ?? { x: 0, y: 1 };
  if (input.foul) useFoul(world, a, input.foul);
}

// AI：おおむね鬼をじゃまして仲間を助け、ときどき逃走者を道連れにする
function think(world, a, dt) {
  const b = a.brain;
  if ((b.think -= dt) > 0) return;
  b.think = 0.5;
  if (b.aggression <= 0 || world.lobGap > 0 || !canFoul(world, a, 'lob') || (canSee(world, a) && world.dice() < b.caution)) return;
  const others = world.actors.filter((o) => o.role === 'runner' && !concealed(o));
  const target = world.dice() < S.foe || !others.length ? getOni(world) : others[Math.floor(world.dice() * others.length)];
  a.face = norm(target.x - a.x, target.y - a.y);
  if (!useFoul(world, a, 'lob')) return;
  world.lobGap = S.between;
  b.think = a.cooldown.lob + world.dice() * S.think;
}

export function stepLobs(world, dt) {
  world.lobGap = Math.max(0, world.lobGap - dt);
  world.lobs = world.lobs.filter((p) => {
    if ((p.left -= dt) > 0) return true;
    const { radius, stagger: time, wobble } = LOBS[p.kind];
    const near = world.actors.filter((o) => o.role !== 'out' && !o.lock && !intangible(o) && o.heckled <= 0 && dist(o, p) <= radius)
      .sort((q, r) => dist(q, p) - dist(r, p));
    for (const o of near) {
      if (wobble) {
        o.wobble = Math.max(o.wobble, wobble);
        succeed(world, p.foul, o);
      } else if (!stagger(world, o, p.foul, time)) continue;
      o.heckled = S.spare;
      if (!wobble) break;
    }
    world.events.push({ type: 'plop', kind: p.kind, x: p.x, y: p.y });
    return false;
  });
}
