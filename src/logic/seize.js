// 掴む：近くの相手を掴んで、引きずる・盾にする・投げ飛ばす。だれでも使える反則。
// 鬼のタッチ（捕獲。grab.js のあがきで振りほどく）とは別物で、掴んだだけでは捕まえたことにならない。
// 掴んでいる側は a.seizing = { id, left, age, angle, foul }、掴まれた側は lock.kind = 'seized' になる。
import { FOULS, TUNE } from './config.js';
import { angleDiff, clamp, norm, resolveCollision } from './geometry.js';
import { disable, facing, instant, resent, stopMotion, succeed, finishFoul, taggable } from './fouls.js';
import { witness } from './referee.js';

const S = FOULS.seize;
const find = (world, id) => world.actors.find((a) => a.id === id);
export const heldBy = (world, a) => (a.seizing ? find(world, a.seizing.id) : null);
export const holderOf = (world, a) => world.actors.find((o) => o.seizing?.id === a.id) ?? null;

// 掴んだ。鬼は力が強く、早く振りほどく
export function takeHold(world, a, target, foul) {
  stopMotion(world, target);
  target.lock = { kind: 'seized', left: Infinity };
  a.seizing = { id: target.id, left: target.role === 'oni' ? S.holdOni : S.hold, age: 0, angle: Math.atan2(target.y - a.y, target.x - a.x), foul };
  succeed(world, foul, target);
  world.events.push({ type: 'seize', id: target.id, by: a.id });
}

// 手を離す。相手の行動不能は、掴みによるものだけを解く
export function letGo(world, a) {
  const { foul } = a.seizing;
  const target = heldBy(world, a);
  a.seizing = null;
  if (target.lock?.kind === 'seized') target.lock = null;
  finishFoul(world, foul);
  return target;
}

export const canHurl = (a) => Boolean(a.seizing) && a.seizing.age >= S.windup;

// 向いている方へ投げ飛ばす。落ちた相手はしばらく起き上がれない（鬼なら、あがかれずにタッチできる）
export function hurl(world, a, foul) {
  const f = FOULS.hurl;
  const target = letGo(world, a);
  disable(world, target, 'fall', f.stun);
  target.tossed = 1.2;
  target.toss = { by: a.id, foul, left: 1.2 };
  target.motion = { kind: 'shoved', foul: null, dir: { ...a.face }, left: f.time, speed: f.speed };
  resent(a, target);
  succeed(world, foul, target);
  instant(world, a, foul);
}

// 鬼の手が target に届いた。掴んでいる相手を鬼の方へ向けていれば、そちらが代わりに触られる。
// 盾にされた側も、ふつうにあがける
export function shielded(world, oni, target) {
  const holder = target.seizing ? target : holderOf(world, target);
  if (!holder || holder === oni) return target;
  const held = heldBy(world, holder);
  if (held === oni || !taggable(world).includes(held) || facing(holder, oni) > S.shieldAngle) return target;
  letGo(world, holder);
  resent(holder, held);
  const away = norm(holder.x - oni.x, holder.y - oni.y);
  holder.motion = { kind: 'sprint', foul: null, dir: away.x || away.y ? away : { ...holder.face }, left: 0.25, speed: 300 };
  holder.stamina = Math.max(0, holder.stamina - FOULS.shield.stamina);
  const foul = { kind: 'shield', by: holder.id, hit: false, seen: false, done: false, credited: false };
  world.events.push({ type: 'shield', id: holder.id, targetId: held.id });
  succeed(world, foul, held);
  instant(world, holder, foul);
  return held;
}

// press: プレイヤーがこのステップで何かのボタンを押したか（掴まれているときは、連打で早く抜けられる）
export function stepSeize(world, press, dt) {
  for (const a of world.actors) {
    const g = a.seizing;
    if (!g) continue;
    const target = heldBy(world, a);
    // 殴られた・滑った・捕まったなどで、手が離れた
    if (a.role === 'out' || a.lock || a.motion || target.lock?.kind !== 'seized') {
      const freed = target.lock?.kind === 'seized';
      letGo(world, a);
      if (freed) target.guard = TUNE.wakeGuard;
      continue;
    }
    g.age += dt;
    g.left -= dt * (target.brain ? 1 : S.playerPace);
    if (target.isPlayer && press) g.left -= S.mash * target.perks.mash;
    witness(world, a, g.foul); // 掴んでいる間は、ずっと見つかるおそれがある
    if (a.lock) continue; // 退場ペナルティ。次のステップで手が離れる
    if (g.left <= 0) { // 振りほどかれた
      letGo(world, a);
      a.lock = { kind: 'stiff', left: S.breakStiff };
      target.guard = TUNE.wakeGuard;
      target.slippery = Math.max(target.slippery, S.slippery);
      world.events.push({ type: 'unhand', id: target.id, by: a.id });
      continue;
    }
    // 掴んだ相手を、向いている方の目の前に置く。壁を抜けないよう、手元から少しずつ押し出す
    g.angle += clamp(angleDiff(Math.atan2(a.face.y, a.face.x), g.angle), -S.swing * dt, S.swing * dt);
    const p = { x: a.x, y: a.y, z: a.z };
    for (let i = 0; i < 3; i++) {
      p.x += (Math.cos(g.angle) * S.gap) / 3;
      p.y += (Math.sin(g.angle) * S.gap) / 3;
      resolveCollision(world.stage, p, TUNE.radius);
    }
    Object.assign(target, { x: p.x, y: p.y, z: a.z, vz: 0, air: a.air, top: a.z, vel: { x: 0, y: 0 }, face: norm(a.x - p.x, a.y - p.y) });
    if (!target.face.x && !target.face.y) target.face = { x: -a.face.x, y: -a.face.y };
  }
}
