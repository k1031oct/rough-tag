// 1ラウンドの状態と進行。描画・入力・音には依存しない。
// 表現層へは world.events（直前の step で起きたこと）と状態の読み取りだけで伝える。
import { SPEC, TUNE } from './config.js';
import { CHARACTERS, CHARACTER_IDS } from './characters.js';
import { SCHOOLYARD } from './stages.js';
import { createRng } from './rng.js';
import { dist, norm, resolveCollision } from './geometry.js';
import { createReferee, stepInfamy, stepReferee } from './referee.js';
import { punch, startSlide, stepSlide } from './fouls.js';
import { aiInput, createBrain } from './ai.js';

export const STEP = 1 / 60;
const IDLE = { x: 0, y: 0, dash: false, punch: false, slide: false };

// にげろモードのラウンドを作る。プレイヤーは step に渡す入力で動く。
export function createWorld({ seed = 1, playerId = 'pyoko', stage = SCHOOLYARD } = {}) {
  const rng = createRng(seed);
  const others = CHARACTER_IDS.filter((id) => id !== playerId);
  const oniId = others[Math.floor(rng() * others.length)];
  const spots = stage.spawns.slice(1);
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }
  const actors = CHARACTER_IDS.map((id) => {
    const [x, y] = id === oniId ? stage.spawns[0] : spots.pop();
    const isPlayer = id === playerId;
    return {
      id, x, y, isPlayer,
      role: id === oniId ? 'oni' : 'runner',
      face: { x: 1, y: 0 },
      moving: false,
      dashing: false,
      stamina: SPEC.staminaMax,
      exhausted: false,
      infamy: 0,
      infamyHold: 0,
      lock: null, // 行動不能 { kind: stun|fall|stiff|penalty|count, left }
      guard: 0,
      slide: null,
      punchShow: 0,
      cooldown: { punch: 0, slide: 0 },
      caughtAt: null, // 最初に捕まった時刻
      brain: isPlayer ? null : createBrain(CHARACTERS[id]),
      stats: { fouls: 0, unseenFouls: 0, penalties: 0 },
    };
  });
  return {
    stage, rng, actors, playerId,
    firstOniId: oniId,
    lastOniId: null,
    noTagBack: 0,
    referee: createReferee(stage),
    phase: 'countdown', // countdown → play → over
    countdown: TUNE.countdown,
    timeLeft: SPEC.roundTime,
    result: null,
    events: [],
  };
}

export const getPlayer = (world) => world.actors.find((a) => a.id === world.playerId);

export function step(world, playerInput = IDLE, dt = STEP) {
  world.events = [];
  if (world.phase === 'over') return;
  if (world.phase === 'countdown') {
    world.countdown -= dt;
    if (world.countdown <= 0) {
      world.phase = 'play';
      world.events.push({ type: 'start' });
    }
  } else {
    world.timeLeft = Math.max(0, world.timeLeft - dt);
  }
  world.noTagBack = Math.max(0, world.noTagBack - dt);
  stepReferee(world, dt);
  for (const a of world.actors) {
    tickTimers(a, dt);
    act(world, a, a.brain ? aiInput(world, a, dt) : playerInput, dt);
  }
  if (world.phase !== 'play') return;
  tag(world);
  if (world.phase === 'play' && world.timeLeft <= 0) finish(world, 'escaped');
}

function tickTimers(a, dt) {
  stepInfamy(a, dt);
  a.guard = Math.max(0, a.guard - dt);
  a.punchShow = Math.max(0, a.punchShow - dt);
  for (const k in a.cooldown) a.cooldown[k] = Math.max(0, a.cooldown[k] - dt);
  if (a.lock && (a.lock.left -= dt) <= 0) {
    if (a.role === 'oni') a.guard = TUNE.wakeGuard;
    a.lock = null;
  }
}

function act(world, a, input, dt) {
  const waiting = a.role === 'oni' && world.phase === 'countdown';
  let dir = norm(input.x, input.y);
  a.moving = false;
  a.dashing = false;
  if (!a.lock && !waiting) {
    if (!a.slide && (dir.x || dir.y)) a.face = dir;
    if (input.punch) punch(world, a);
    else if (input.slide) startSlide(world, a);
  }
  if (a.lock || waiting) dir = { x: 0, y: 0 };

  let speed = 0;
  if (a.slide) {
    dir = a.slide.dir;
    speed = TUNE.slideSpeed;
  } else if (dir.x || dir.y) {
    a.moving = true;
    speed = (a.role === 'oni' ? TUNE.oniSpeed : TUNE.runnerSpeed) * Math.min(1, Math.hypot(input.x, input.y));
    if (input.dash && !a.exhausted) {
      a.dashing = true;
      speed *= TUNE.dashMul;
    }
  }
  if (a.dashing) {
    a.stamina = Math.max(0, a.stamina - SPEC.dashCost * dt);
    if (a.stamina === 0) a.exhausted = true;
  } else if (!a.slide) {
    a.stamina = Math.min(SPEC.staminaMax, a.stamina + (a.moving ? TUNE.staminaRegenMove : TUNE.staminaRegenIdle) * dt);
    if (a.stamina >= TUNE.exhaustedUntil) a.exhausted = false;
  }
  a.x += dir.x * speed * dt;
  a.y += dir.y * speed * dt;
  const push = resolveCollision(world.stage, a, TUNE.radius);
  stepSlide(world, a, push, dt);
}

// タッチは正規行為なので悪名は付かない。
function tag(world) {
  const oni = world.actors.find((a) => a.role === 'oni');
  if (oni.lock) return;
  const hit = world.actors
    .filter((a) => a.role === 'runner' && !(a.id === world.lastOniId && world.noTagBack > 0))
    .map((a) => ({ a, d: dist(a, oni) }))
    .filter(({ d }) => d <= TUNE.tagRange)
    .sort((p, q) => p.d - q.d)[0];
  if (!hit) return;
  const { a } = hit;
  a.caughtAt ??= SPEC.roundTime - world.timeLeft;
  world.events.push({ type: 'tag', id: a.id, by: oni.id });
  if (a.id === world.playerId) {
    finish(world, 'caught');
    return;
  }
  // 鬼の交代
  oni.role = 'runner';
  a.role = 'oni';
  a.slide = null;
  if (a.lock?.kind !== 'penalty' || a.lock.left < TUNE.newOniFreeze) a.lock = { kind: 'count', left: TUNE.newOniFreeze };
  world.lastOniId = oni.id;
  world.noTagBack = TUNE.noTagBack + a.lock.left;
}

function finish(world, outcome) {
  const player = getPlayer(world);
  const runners = world.actors.filter((a) => a.id !== world.firstOniId);
  // 最初の逃走者5体のうち、プレイヤーより長く捕まらずにいる数 + 1
  const rank = outcome === 'escaped' ? 1 : 1 + runners.filter((a) => a !== player && a.caughtAt === null).length;
  world.phase = 'over';
  world.result = {
    outcome, rank, runners: runners.length,
    survived: SPEC.roundTime - world.timeLeft,
    ...player.stats,
  };
  world.events.push({ type: 'over', outcome });
}
