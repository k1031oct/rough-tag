// 段階1の犯則：パンチとスライディング（どちらも逃げる側用）。
import { SPEC, TUNE } from './config.js';
import { dist, norm, sightClear } from './geometry.js';
import { witness } from './referee.js';

export function canFoul(world, a, kind) {
  return world.phase === 'play' && a.role === 'runner' && !a.lock && !a.slide
    && a.cooldown[kind] <= 0 && a.stamina >= SPEC[kind].stamina;
}

function vulnerable(oni) {
  return !oni.lock && oni.guard <= 0;
}

function land(world, a, foul, oni, lockKind) {
  oni.lock = { kind: lockKind, left: SPEC[foul.kind].stun };
  foul.hit = true;
  a.stats.fouls += 1;
  world.events.push({ type: 'hit', kind: foul.kind, id: a.id, targetId: oni.id });
}

// 犯則が終わった時点で、命中していて一度も見られていなければ「目撃ゼロ成功」
function settle(world, a, foul) {
  if (!foul.hit || foul.seen) return;
  a.stats.unseenFouls += 1;
  world.events.push({ type: 'unseen', id: a.id });
}

export function punch(world, a) {
  if (!canFoul(world, a, 'punch')) return;
  const oni = world.actors.find((o) => o.role === 'oni');
  a.stamina -= SPEC.punch.stamina;
  a.cooldown.punch = SPEC.punch.cooldown;
  const near = dist(a, oni) <= TUNE.punchRange && sightClear(world.stage, a, oni);
  if (near) a.face = norm(oni.x - a.x, oni.y - a.y); // 射程内なら自動で鬼に向く
  a.punchShow = TUNE.punchShow;
  const foul = { kind: 'punch', hit: false, seen: false };
  world.events.push({ type: 'foul', kind: 'punch', id: a.id });
  if (near && vulnerable(oni)) land(world, a, foul, oni, 'stun');
  else a.lock = { kind: 'stiff', left: SPEC.punch.missStiff };
  witness(world, a, foul);
  settle(world, a, foul);
}

export function startSlide(world, a) {
  if (!canFoul(world, a, 'slide')) return;
  a.stamina -= SPEC.slide.stamina;
  a.cooldown.slide = TUNE.slideCooldown;
  a.slide = { kind: 'slide', hit: false, seen: false, left: TUNE.slideTime, dir: { ...a.face } };
  world.events.push({ type: 'foul', kind: 'slide', id: a.id });
}

// 移動後に呼ぶ。push は壁からの押し出しの向き。
export function stepSlide(world, a, push, dt) {
  const s = a.slide;
  if (!s) return;
  s.left -= dt;
  const oni = world.actors.find((o) => o.role === 'oni');
  if (!s.hit && vulnerable(oni) && dist(a, oni) <= TUNE.slideHitRange) land(world, a, s, oni, 'fall');
  const crashed = push.x * s.dir.x + push.y * s.dir.y < -0.5;
  if (crashed) {
    a.lock = { kind: 'fall', left: SPEC.slide.wallFall };
    world.events.push({ type: 'crash', id: a.id });
  }
  witness(world, a, s); // ペナルティになった場合は lock が上書きされる
  if (crashed || s.left <= 0 || !a.slide) {
    a.slide = null;
    settle(world, a, s);
  }
}
