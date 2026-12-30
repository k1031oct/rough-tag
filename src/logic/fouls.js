// 犯則の実行。判定（悪名・目撃）は referee.js、いつ使うかは ai.js かプレイヤーが決める。
import { CHARACTERS } from './characters.js';
import { FOULS, TERRAIN, TUNE } from './config.js';
import { angleDiff, clamp, dist, norm, pathClear, resolveCollision, sightClear, wallClear } from './geometry.js';
import { addInfamy, witness } from './referee.js';
import { canHurl, hurl, takeHold } from './seize.js';
import { lob, canLob } from './sideline.js';
import { award } from './tricks.js';
import { nearTrinket, pickUp, pitch } from './trinkets.js';

export const getOni = (world) => world.actors.find((a) => a.role === 'oni');
// 地中にいる間は、触れることも触れられることもない
export const intangible = (a) => a.motion?.kind === 'burrow';
// 相手をつかんでいる最中の鬼は無防備で、殴れば仲間を助けられる
const vulnerable = (a) => a.role !== 'out' && (!a.lock || a.lock.kind === 'grab') && a.guard <= 0 && !intangible(a) && a.motion?.kind !== 'roll';
export const enemiesOf = (world, a) => world.actors.filter((o) => (a.role === 'oni' ? o.role === 'runner' : o.role === 'oni'));
// パンチとスライディングは、鬼にも逃走者にも当たる（ホー先生は actors に入らないので対象外）
const anyoneBut = (world, a) => world.actors.filter((o) => o !== a && o.role !== 'out');

// 高さが違いすぎる相手には届かない
export const level = (a, b, reach = TERRAIN.reach) => Math.abs((a.z ?? 0) - (b.z ?? 0)) <= reach;

function nearest(a, list, range, reach) {
  let best = null;
  let d = range;
  for (const o of list) {
    const q = dist(a, o);
    if (q <= d && level(a, o, reach)) {
      d = q;
      best = o;
    }
  }
  return best;
}

// slot: 'special'（キャラ固有）、'taunt'（あおり）と 'seize' はだれでもいつでも、共通犯則の種類のどれか。使えないものは null
// 'seize' は「掴む・拾う → もう一度で投げる」。掴める相手が正面にいなければ、足元の小物を拾う（pickup だけは反則ではない）
// 場外（role が out）では 'lob' だけが使える
export function slotKind(world, a, slot) {
  if (a.role === 'out') return slot === 'lob' ? slot : null;
  if (slot === 'taunt') return slot;
  if (slot === 'seize') {
    if (a.seizing) return 'hurl';
    if (a.holding) return 'pitch';
    return nearTrinket(world, a) && (a.cooldown.seize > 0 || !seizeTarget(world, a)) ? 'pickup' : slot;
  }
  if (slot !== 'special') return a.loadout[a.role]?.includes(slot) ? slot : null;
  const kind = CHARACTERS[a.id].signature;
  return kind === 'double' && a.again > 0 ? 'slide2' : kind;
}

export function canFoul(world, a, slot) {
  const kind = slotKind(world, a, slot);
  if (!kind || world.phase !== 'play' || a.lock || a.motion) return false;
  if (kind === 'pickup') return true;
  if (a.seizing && kind !== 'hurl') return false; // 両手がふさがっている
  const f = FOULS[kind];
  if (kind === 'hurl') return a.stamina >= f.stamina && canHurl(a);
  if (kind === 'pitch') return a.stamina >= f.stamina;
  if (kind === 'lob' && !canLob(a)) return false;
  if (a.stamina < f.stamina || (kind !== 'slide2' && a.cooldown[slot] > 0)) return false;
  if (kind === 'kick') return kickable(world, a) !== null;
  if (kind === 'trap') return world.traps.filter((t) => t.owner === a.id).length < f.max;
  return true;
}

export function useFoul(world, a, slot) {
  if (!canFoul(world, a, slot)) return false;
  const kind = slotKind(world, a, slot);
  if (kind === 'pickup') return pickUp(world, a);
  a.stamina -= FOULS[kind].stamina;
  if (kind === 'slide2') a.again = 0;
  else if (kind !== 'hurl' && kind !== 'pitch') a.cooldown[slot] = FOULS[kind].cooldown;
  const foul = { kind: kind === 'double' ? 'slide' : kind, by: a.id, hit: false, seen: false, done: false, credited: false };
  a.gesture = { kind: foul.kind, left: TUNE.gestureTime };
  world.events.push({ type: 'foul', kind: foul.kind, id: a.id });
  START[kind](world, a, foul);
  return true;
}

// 評価の元になる成功数を1つ増やす。評価に数えない犯則（あがき）は増やさない
function tally(world, foul, key) {
  if (!FOULS[foul.kind].unscored) world.actors.find((a) => a.id === foul.by).stats[key] += 1;
}

// 効果が出た。1回の犯則につき成功は1度だけ数える
export function succeed(world, foul, target) {
  world.events.push({ type: 'hit', kind: foul.kind, id: foul.by, targetId: target?.id ?? null });
  if (foul.hit) return;
  foul.hit = true;
  tally(world, foul, 'fouls');
  credit(world, foul);
}

// 行為が終わり、効果も出ていて、一度も見られていなければ「目撃ゼロ成功」
function credit(world, foul) {
  if (!foul.hit || !foul.done || foul.seen || foul.credited) return;
  foul.credited = true;
  tally(world, foul, 'unseenFouls');
  if (foul.trick) award(world, world.actors.find((a) => a.id === foul.by), foul.trick);
  world.events.push({ type: 'unseen', id: foul.by });
}

export function finishFoul(world, foul) {
  foul.done = true;
  credit(world, foul);
}

// その場で終わる犯則の締め
export function instant(world, a, foul) {
  witness(world, a, foul);
  finishFoul(world, foul);
}

export function disable(world, target, kind, left) {
  stopMotion(world, target);
  target.lock = { kind, left };
}

// 物が当たって、一瞬よろける。つかみ合いの最中・倒れている・起き上がった直後の相手には効かない
// （投げ物で、捕獲を止めたり、起き上がれないようにしたりはできない）
export function stagger(world, target, foul, time) {
  if (target.lock || !vulnerable(target)) return false;
  disable(world, target, 'stiff', time);
  succeed(world, foul, target);
  return true;
}

export function stopMotion(world, a) {
  const m = a.motion;
  a.motion = null;
  if (m?.foul) finishFoul(world, m.foul);
}

const start = (a, kind, foul, dir, extra = {}) => {
  a.motion = { kind, foul, dir: { ...dir }, left: FOULS[kind].time, speed: FOULS[kind].speed, ...extra };
  a.face = { ...dir };
};
const toward = (a, b) => {
  const d = norm(b.x - a.x, b.y - a.y);
  return d.x || d.y ? d : { ...a.face };
};

// 蹴り出せる障害物（すぐそばにあるもの）
function kickable(world, a) {
  for (const o of world.stage.obstacles) {
    const p = { x: clamp(a.x, o.x, o.x + o.w), y: clamp(a.y, o.y, o.y + o.h) };
    if (dist(a, p) <= FOULS.kick.range) return o;
  }
  return null;
}

export const facing = (a, o) => Math.abs(angleDiff(Math.atan2(o.y - a.y, o.x - a.x), Math.atan2(a.face.y, a.face.x)));

// パンチの相手：正面にいる一番近い者。正面に誰もいなければ、射程内の鬼へ振り向いて殴る
export function punchTarget(world, a) {
  const f = FOULS.punch;
  const list = anyoneBut(world, a).filter((o) => !intangible(o) && wallClear(world.stage, a, o));
  return nearest(a, list.filter((o) => facing(a, o) <= f.halfAngle), f.range)
    ?? nearest(a, list.filter((o) => o.role !== a.role), f.range);
}

// 味方に当てられた逃走者は、次のラウンドで仕返しに来る。仕返しを果たせば気が済む
export function resent(a, target) {
  if (target.role === a.role) target.nextGrudge = a.id;
  if (a.grudge === target.id) a.grudge = null;
}

// 掴む相手：正面にいる一番近い者。手すきの相手だけ（掴んでいる最中の者どうしの取り合いはしない）
export function seizeTarget(world, a) {
  const f = FOULS.seize;
  return nearest(a, anyoneBut(world, a).filter((o) => vulnerable(o) && !o.seizing && facing(a, o) <= f.halfAngle && wallClear(world.stage, a, o)), f.range, TERRAIN.lowReach);
}

// あおる相手：近くにいて、こちらが見えている一番近い敵。高さは問わない（遊具の上からでもよい）
export function tauntTarget(world, a) {
  return nearest(a, enemiesOf(world, a).filter((o) => !intangible(o) && sightClear(world.stage, a, o)), FOULS.taunt.range, Infinity);
}

const START = {
  seize(world, a, foul) {
    const target = seizeTarget(world, a);
    if (target) {
      a.face = toward(a, target);
      takeHold(world, a, target, foul); // 見られるかどうかは、離すまで seize.js が見続ける
      witness(world, a, foul);
      return;
    }
    a.lock = { kind: 'stiff', left: FOULS.seize.missStiff };
    instant(world, a, foul);
  },
  hurl,
  pitch,
  lob,
  taunt(world, a, foul) {
    const target = tauntTarget(world, a);
    if (target) a.face = toward(a, target);
    start(a, 'taunt', foul, a.face);
    foul.targetId = target?.id ?? null;
  },
  punch(world, a, foul) {
    const f = FOULS.punch;
    const target = punchTarget(world, a);
    if (target) a.face = toward(a, target);
    if (target && vulnerable(target)) {
      disable(world, target, 'stun', f.stun);
      // 殴った向きへ突き飛ばす。味方を鬼の側へ飛ばせば「身代わり」になる
      target.toss = { by: a.id, foul, left: 1.2 }; // だれが突っ込ませたか（tricks.js）
      target.tossed = 1.2; // この間に高所から落ちる・水たまりや回る遊具に突っ込むと、痛手が増える
      target.motion = { kind: 'shoved', foul: null, dir: { ...a.face }, left: f.knockTime, speed: f.knock };
      resent(a, target);
      succeed(world, foul, target);
    } else a.lock = { kind: 'stiff', left: f.missStiff };
    instant(world, a, foul);
  },
  slide: (world, a, foul) => start(a, 'slide', foul, a.face),
  double(world, a, foul) {
    start(a, 'slide', foul, a.face);
    a.again = FOULS.slide.time + FOULS.double.window;
  },
  slide2: (world, a, foul) => start(a, 'slide2', foul, a.face),
  sand(world, a, foul) {
    const f = FOULS.sand;
    // 砂場では、遠くまで届いて長く効く
    const rich = a.zone === 'sandbox';
    const range = f.range * (rich ? TERRAIN.sandReach : 1);
    const near = nearest(a, enemiesOf(world, a), range);
    if (near) a.face = toward(a, near);
    a.gesture.face = { ...a.face };
    if (rich) foul.trick = 'sandbox';
    for (const o of enemiesOf(world, a)) {
      if (dist(a, o) > range || facing(a, o) > f.halfAngle || intangible(o) || !level(a, o) || !wallClear(world.stage, a, o)) continue;
      o.blind = f.blind * (rich ? TERRAIN.sandBlind : 1);
      succeed(world, foul, o);
    }
    instant(world, a, foul);
  },
  kick(world, a, foul) {
    const target = getOni(world);
    const dir = toward(a, target);
    a.face = { ...dir };
    world.props.push({
      id: ++world.nextId, x: a.x + dir.x * 30, y: a.y + dir.y * 30, dir, foul,
      left: FOULS.kick.rollTime, rest: FOULS.kick.restTime, box: null,
    });
    instant(world, a, foul);
  },
  rocket: (world, a, foul) => start(a, 'rocket', foul, a.face),
  trap(world, a, foul) {
    world.traps.push({ id: ++world.nextId, owner: a.id, x: a.x, y: a.y, z: a.z, arm: FOULS.trap.armTime, foul });
    instant(world, a, foul);
  },
  phase: (world, a, foul) => start(a, 'phase', foul, a.face),
  lure(world, a, foul) {
    const f = FOULS.lure;
    for (const o of enemiesOf(world, a)) {
      if (!o.brain || o.lock || o.lureGuard > 0 || dist(a, o) > f.range) continue;
      o.lured = { x: a.x, y: a.y, left: f.time };
      o.lureGuard = f.time + 5; // 続けざまには引っかからない
      succeed(world, foul, o);
    }
    instant(world, a, foul);
  },
  reach(world, a, foul) {
    const f = FOULS.reach;
    const target = nearest(a, taggable(world).filter((o) => wallClear(world.stage, a, o)), f.range);
    if (target) {
      a.face = toward(a, target);
      a.gesture.length = dist(a, target);
      succeed(world, foul, target);
    } else a.lock = { kind: 'stiff', left: f.missStiff };
    instant(world, a, foul);
    if (target && a.lock?.kind !== 'penalty') world.capture(a, target);
  },
  burrow: (world, a, foul) => start(a, 'burrow', foul, a.face),
  decoy(world, a, foul) {
    world.decoys.push({ id: ++world.nextId, owner: a.id, side: a.role, x: a.x, y: a.y, z: a.z, left: FOULS.decoy.time });
    if (enemiesOf(world, a).some((o) => dist(a, o) <= FOULS.decoy.range && !o.lock)) succeed(world, foul, null);
    instant(world, a, foul);
  },
  roll: (world, a, foul) => start(a, 'roll', foul, a.face),
  cloud(world, a, foul) {
    world.clouds.push({ id: ++world.nextId, owner: a.id, x: a.x, y: a.y, z: a.z, left: FOULS.cloud.time, foul });
    instant(world, a, foul);
  },
  bark(world, a, foul) {
    const f = FOULS.bark;
    for (const o of enemiesOf(world, a)) if (dist(a, o) <= f.range) stagger(world, o, foul, f.stun);
    if (!foul.hit) a.lock = { kind: 'stiff', left: f.missStiff };
    instant(world, a, foul);
    if (!foul.seen) addInfamy(world, a, f.unseenInfamy, false);
  },
  feint(world, a, foul) {
    const f = FOULS.feint;
    const target = nearest(a, enemiesOf(world, a).filter((o) => vulnerable(o) && !o.lock && facing(a, o) <= f.halfAngle && wallClear(world.stage, a, o)), f.range);
    if (target) {
      a.face = toward(a, target);
      stagger(world, target, foul, f.stun);
      target.blind = Math.max(target.blind, f.blind);
    } else a.lock = { kind: 'stiff', left: f.missStiff };
    instant(world, a, foul);
    if (target && a.role === 'runner' && !a.lock) a.motion = { kind: 'sprint', foul: null, dir: { x: -a.face.x, y: -a.face.y }, left: f.hop, speed: f.speed };
  },
  dive(world, a, foul) {
    const target = nearest(a, enemiesOf(world, a).filter((o) => wallClear(world.stage, a, o)), FOULS.dive.aim);
    start(a, 'dive', foul, target ? toward(a, target) : a.face);
  },
};

export function taggable(world) {
  return world.actors.filter((a) => a.role === 'runner' && !intangible(a) && a.slippery <= 0 && !(a.id === world.lastOniId && world.noTagBack > 0));
}

// 犯則などによる移動中の衝突。飛んでいる間は低い障害物を、すり抜け中はすべての障害物を無視する。
export function collide(world, a) {
  const kind = a.motion?.kind;
  if (kind !== 'phase' && kind !== 'dive') return resolveCollision(world.stage, a, TUNE.radius);
  const obstacles = kind === 'dive' ? world.stage.obstacles.filter((o) => o.tall) : [];
  if (kind === 'phase' && !pathClear(world.stage, a, { x: a.x + 0.01, y: a.y }, 0)) {
    if (!a.motion.foul.hit) succeed(world, a.motion.foul, null);
  }
  return resolveCollision({ ...world.stage, obstacles }, a, TUNE.radius);
}

// 移動後に呼ぶ。push は壁からの押し出しの向き。
export function stepMotion(world, a, push, dt) {
  const m = a.motion;
  if (!m) return;
  m.left -= dt;
  const f = FOULS[m.kind];
  const crashed = push.x * m.dir.x + push.y * m.dir.y < -0.5;
  if ((m.kind === 'slide' || m.kind === 'slide2') && (a.zone === 'wax' || a.zone === 'puddle')) m.foul.trick = 'wax';
  const strike = (lockKind, time, list = enemiesOf(world, a), reach = undefined) => {
    const t = nearest(a, list.filter(vulnerable), f.range, reach);
    if (!t) return false;
    resent(a, t);
    disable(world, t, lockKind, time);
    succeed(world, m.foul, t);
    return true;
  };
  const crash = (kind, left) => {
    a.lock = { kind, left };
    world.events.push({ type: 'crash', id: a.id });
  };
  let over = m.left <= 0;
  let bounce = null;
  switch (m.kind) {
    case 'slide':
    case 'slide2':
      strike('fall', f.stun, anyoneBut(world, a), TERRAIN.lowReach); // 通り道にいた全員を転ばせる。成功は1回と数える
      if (crashed) crash('fall', f.wallFall);
      over ||= crashed;
      break;
    case 'roll':
      strike('stun', f.stun);
      over ||= crashed;
      if (over) a.lock = { kind: 'stun', left: f.dizzy };
      break;
    case 'dive': {
      const hit = strike('stun', f.stun, undefined, Infinity);
      over ||= crashed || hit;
      if (over) {
        world.events.push({ type: 'land', id: a.id });
        if (!m.foul.hit) a.lock = { kind: 'stiff', left: f.missStiff };
        else if (a.role === 'runner') bounce = { x: -m.dir.x, y: -m.dir.y }; // つついた反動で飛びのく
      }
      break;
    }
    case 'rocket':
      if (crashed) crash('stun', f.wallStun);
      over ||= crashed;
      break;
    case 'burrow':
      if (over) {
        a.motion = null; // 地上に出てから判定する
        strike('fall', f.trip);
        world.events.push({ type: 'land', id: a.id });
      }
      break;
    case 'taunt':
      break;
    default:
      over ||= crashed;
  }
  // 地中の移動は見えない。出てきた瞬間だけが目撃の対象
  if (m.foul && (m.kind !== 'burrow' || over)) witness(world, a, m.foul);
  if (!over) return;
  // あおりは、相手の近くで最後までやり切り、一度も見られなかったときだけポイントになる
  if (m.kind === 'taunt' && m.foul.targetId && !m.foul.seen) {
    const paid = a.stats.taunts < f.max;
    if (paid) a.stats.taunts += 1;
    world.events.push({ type: 'taunt', id: a.id, targetId: m.foul.targetId, paid });
  }
  if (m.kind === 'phase' && !m.foul.seen) addInfamy(world, a, f.unseenInfamy, false);
  a.motion = bounce && a.lock?.kind !== 'penalty' ? { kind: 'sprint', foul: null, dir: bounce, left: 0.25, speed: 300 } : null;
  if (m.foul) finishFoul(world, m.foul);
}

// 捕獲がロケットダッシュによるものなら成功に数える
export function creditCapture(world, oni, target) {
  if (oni.motion?.kind === 'rocket') succeed(world, oni.motion.foul, target);
}

// 地面に残るもの：罠・煙・人形・転がした玉
export function stepThings(world, dt) {
  const present = world.actors.filter((a) => a.role !== 'out' && !intangible(a));
  world.traps = world.traps.filter((t) => {
    t.arm -= dt;
    const owner = present.find((o) => o.id === t.owner);
    if (!owner || dist(owner, t) > FOULS.trap.range + 4) t.left = true; // 置いた本人は、一度離れてから踏む
    if (t.arm > 0) return true;
    const a = present.find((o) => (o !== owner || t.left) && !o.lock && o.guard <= 0 && o.motion?.kind !== 'dive' && dist(o, t) <= FOULS.trap.range && level(o, t, TERRAIN.lowReach));
    if (!a) return true;
    disable(world, a, 'fall', FOULS.trap.trip);
    if (a.id !== t.owner && a.role === 'runner') succeed(world, t.foul, a);
    else world.events.push({ type: 'crash', id: a.id });
    return false;
  });
  world.clouds = world.clouds.filter((c) => {
    c.left -= dt;
    for (const a of present) {
      if (a.id === c.owner || dist(a, c) > FOULS.cloud.range || !level(a, c)) continue;
      const fresh = a.wobble <= 0;
      a.wobble = FOULS.cloud.wobble;
      const owner = world.actors.find((o) => o.id === c.owner);
      if (fresh && enemiesOf(world, owner).includes(a)) succeed(world, c.foul, a);
    }
    return c.left > 0;
  });
  world.decoys = world.decoys.filter((d) => (d.left -= dt) > 0);
  world.props = world.props.filter((p) => stepProp(world, p, dt));
}

function stepProp(world, p, dt) {
  const r = TUNE.propRadius;
  const f = FOULS.kick;
  if (p.left > 0) {
    p.left -= dt;
    p.x += p.dir.x * f.speed * dt;
    p.y += p.dir.y * f.speed * dt;
    const push = resolveCollision(world.stage, p, r);
    const oni = getOni(world);
    if (vulnerable(oni) && level(oni, p) && dist(p, oni) < r + TUNE.radius + 2) {
      disable(world, oni, 'stiff', f.stagger);
      succeed(world, p.foul, oni);
      p.left = 0;
    }
    if (push.x || push.y) p.left = 0;
    if (p.left <= 0) { // 止まったら低い障害物になり、だれの道もふさぐ
      p.box = { kind: 'prop', x: p.x - r, y: p.y - r, w: r * 2, h: r * 2, tall: false, top: r * 2 };
      world.stage.obstacles.push(p.box);
    }
    return true;
  }
  p.rest -= dt;
  if (p.rest > 0) return true;
  world.stage.obstacles = world.stage.obstacles.filter((o) => o !== p.box);
  return false;
}
