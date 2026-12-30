// 1ラウンドの状態と進行。描画・入力・音には依存しない。
// 表現層へは world.events（直前の step で起きたこと）と状態の読み取りだけで伝える。
import { EMOTE_TIME, FOULS, NO_PERKS, ONI_FOULS, RUNNER_KIT, SPEC, TUNE } from './config.js';
import { CHARACTERS, castOf } from './characters.js';
import { SCHOOLYARD } from './stages.js';
import { createRng } from './rng.js';
import { dist, norm } from './geometry.js';
import { createReferee, stepInfamy, stepReferee } from './referee.js';
import { collide, disable, getOni, level, stepMotion, stepThings, taggable, useFoul } from './fouls.js';
import { grab, stepGrab } from './grab.js';
import { shielded, stepSeize } from './seize.js';
import { sendOut, stepLobs, stepSideline } from './sideline.js';
import { stepTrinkets } from './trinkets.js';
import { creditTrickCatch, stepTricks } from './tricks.js';
import { driftOf, footing, jump, ledgeAhead, stepStage, stepTerrain, surfaceAt } from './terrain.js';
import { aiInput, createBrain } from './ai.js';

export const STEP = 1 / 60;
// 入力。jump と press は押した瞬間だけ true（press はどのボタンでもよい。あがきに使う）
// aim と skip は場外だけ：狙う向き { x, y } と、残り時間を見ずにラウンドを終える操作
const IDLE = { x: 0, y: 0, dash: false, jump: false, press: false, foul: null, emote: false };

// mode: 'run'（にげろ：鬼は交代制） / 'oni'（おに：プレイヤーが鬼。捕まった相手は抜ける）
// perks: プレイヤーが装備したスキルの倍率（config.js の NO_PERKS を上書きする）
// cast: 出場する6体。省略すると、プレイヤーと、並び順で先の5体
// common: おにモードで、プレイヤーが選んだ鬼の共通犯則。grudges: 前のラウンドのうらみ { [id]: 相手のid }
export function createWorld({ seed = 1, mode = 'run', playerId = 'pyoko', oniId = null, cast = castOf([playerId, oniId]), common = null, grudges = {}, perks = {}, stage = SCHOOLYARD } = {}) {
  const rng = createRng(seed);
  const others = cast.filter((id) => id !== playerId);
  const firstOniId = mode === 'oni' ? playerId : oniId ?? others[Math.floor(rng() * others.length)];
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const spots = stage.spawns.slice(1);
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }
  const actors = cast.map((id) => {
    const [x, y] = id === firstOniId ? stage.spawns[0] : spots.pop();
    const isPlayer = id === playerId;
    const grudge = isPlayer ? null : grudges[id] ?? null;
    // 使える共通犯則。AIの鬼はロケットダッシュとわなを必ず持ち、残りの1つは毎回変わる
    const loadout = isPlayer
      ? { out: ['lob'], runner: RUNNER_KIT, oni: [ONI_FOULS.includes(common) ? common : 'rocket'] }
      : { out: ['lob'], runner: [...RUNNER_KIT, 'kick'], oni: ['rocket', 'trap', pick(ONI_FOULS.slice(2))] };
    return {
      id, x, y, isPlayer, loadout, grudge,
      perks: isPlayer ? { ...NO_PERKS, ...perks } : NO_PERKS,
      emote: 0, // あおり以外のエモートの残り時間（ルールには影響しない）
      nextGrudge: null,
      role: id === firstOniId ? 'oni' : 'runner', // runner / oni / out（捕まって場外にいる。sideline.js）
      face: { x: 1, y: 0 },
      z: surfaceAt(stage, x, y).z, vz: 0, air: false, climbing: false, // 足元の高さと、縦の動き
      top: 0, // 宙に浮いてからの最高点
      zone: null, // いまいる場所（stages.js の zones の kind）
      carried: false, // 流れや突風に押されているか
      hiding: 0, // 茂みに隠れ続けている時間
      vel: { x: 0, y: 0 }, // 水たまりで残る勢い
      tossed: 0, slipGuard: 0, spun: 0, slippery: 0, // ギミック用の残り時間（terrain.js）
      escapes: 0, // このラウンドで振りほどいた回数
      moving: false,
      dashing: false,
      stamina: SPEC.staminaMax,
      exhausted: false,
      infamy: 0,
      infamyHold: 0,
      lock: null, // 行動不能 { kind: stun|fall|stiff|penalty|count, left }
      guard: 0,
      seizing: null, // 掴んでいる相手（seize.js）
      toss: null, // 殴られた・投げられた勢いの残り { by, foul, left }
      ride: 0, snared: 0, perched: 0, trial: null, trickWait: {}, // ギミック技の判定用（tricks.js）
      bare: false, holding: null, downed: false, // 自分の小物が落ちている / 手に持っている小物の持ち主 / 倒れている（trinkets.js）
      lobs: 0, heckled: 0, // 場外から投げられる残り / 次の投げ込みが効くまで（sideline.js）
      motion: null, // 犯則による移動 { kind, dir, left, speed, foul }
      gesture: null, // 犯則のしぐさ { kind, left }（表示用）
      again: 0, // 二段スライディングの2回目を出せる残り時間
      blind: 0,
      wobble: 0,
      lured: null,
      lureGuard: 0,
      cooldown: {}, // 犯則ごとの待ち時間 { special, punch, … }
      caughtAt: null, // 最初に捕まった時刻
      brain: isPlayer ? null : createBrain(CHARACTERS[id]),
      stats: { fouls: 0, unseenFouls: 0, penalties: 0, taunts: 0, tricks: 0 },
    };
  });
  // 始まりは互いに向き合う（プレイヤーの視界に鬼が入るように）
  const first = actors.find((a) => a.role === 'oni');
  for (const a of actors) a.face = a === first ? { x: 0, y: 1 } : norm(first.x - a.x, first.y - a.y);
  const world = {
    mode, rng, actors,
    dice: createRng((seed ^ 0x5bd1e995) >>> 0), // 小物と場外用。rng と分けて、ほかの動きの抽選を変えない
    playerId, firstOniId,
    stage: { ...stage, obstacles: [...stage.obstacles] }, // 蹴った玉が障害物として増減する
    lastOniId: null,
    noTagBack: 0,
    grab: null, // つかみ合いの最中 { oniId, preyId, t, at, width }
    referee: createReferee(stage),
    traps: [], clouds: [], decoys: [], props: [],
    trinkets: [], lobs: [], lobGap: 0,
    fallen: null, // プレイヤーが捕まった時点の成績（にげろモード）。ラウンドの残りは場外から続く
    nextId: 0,
    phase: 'countdown', // countdown → play → over
    countdown: TUNE.countdown,
    timeLeft: SPEC.roundTime,
    clock: 0,
    result: null,
    events: [],
  };
  world.capture = (oni, target) => {
    if (!world.grab) grab(world, oni, shielded(world, oni, target), capture);
  };
  return world;
}

export const getPlayer = (world) => world.actors.find((a) => a.id === world.playerId);

export function step(world, playerInput = IDLE, dt = STEP) {
  world.events = [];
  if (world.phase === 'over') return;
  world.clock += dt;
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
  stepStage(world);
  stepReferee(world, dt);
  for (const a of world.actors) {
    tickTimers(a, dt);
    if (a.role === 'out') {
      stepSideline(world, a, playerInput, dt);
      if (a.isPlayer && world.fallen && playerInput.skip) finish(world);
      if (world.phase === 'over') return;
      continue;
    }
    act(world, a, a.brain ? aiInput(world, a, dt) : playerInput, dt);
    if (world.phase === 'over') return;
  }
  if (world.phase !== 'play') return;
  stepThings(world, dt);
  stepLobs(world, dt);
  stepSeize(world, playerInput.press, dt);
  stepGrab(world, playerInput.press, dt);
  if (world.phase === 'play' && !world.grab) tag(world);
  if (world.phase === 'play') stepTricks(world, dt);
  if (world.phase === 'play') stepTrinkets(world, dt);
  if (world.phase === 'play' && world.timeLeft <= 0) finish(world, world.mode === 'oni' ? 'timeup' : 'escaped');
}

function tickTimers(a, dt) {
  stepInfamy(a, dt);
  for (const k of ['guard', 'again', 'blind', 'wobble', 'lureGuard', 'heckled']) a[k] = Math.max(0, a[k] - dt);
  for (const k in a.cooldown) a.cooldown[k] = Math.max(0, a.cooldown[k] - dt);
  if (a.gesture && (a.gesture.left -= dt) <= 0) a.gesture = null;
  if (a.lured && (a.lured.left -= dt) <= 0) a.lured = null;
  if (a.lock?.kind === 'fall' && a.zone === 'mat') a.lock.left -= dt; // マットの上では、倍の速さで起き上がる
  if (a.lock?.kind === 'fall') a.lock.left -= dt * (a.perks.rise - 1);
  if (a.lock && (a.lock.left -= dt) <= 0) {
    a.lock = null;
    a.guard = TUNE.wakeGuard;
  }
}

function act(world, a, input, dt) {
  const waiting = a.role === 'oni' && world.phase === 'countdown';
  let dir = norm(input.x, input.y);
  if (a.wobble > 0) { // くさい雲：思った向きに進めない
    const t = Math.sin(world.clock * 5.3) * 1.1;
    dir = { x: dir.x * Math.cos(t) - dir.y * Math.sin(t), y: dir.x * Math.sin(t) + dir.y * Math.cos(t) };
  }
  a.moving = false;
  a.dashing = false;
  if (!a.lock && !waiting) {
    if (!a.motion && (dir.x || dir.y)) a.face = dir;
    if (input.foul) useFoul(world, a, input.foul);
    if (!a.lock && !a.motion && !a.seizing) {
      // ダッシュで低い障害物に突っ込むと、自動で跳び越える
      const vault = (input.dash || input.vault) && !a.air && !a.exhausted && (dir.x || dir.y) && ledgeAhead(world.stage, a, dir);
      if (input.jump || vault) jump(world, a);
    }
    if (world.phase === 'over') return;
  }
  if (a.lock || waiting) dir = { x: 0, y: 0 };
  if (dir.x || dir.y || a.lock || a.motion || a.air || a.seizing) a.emote = 0;
  else if (input.emote) {
    a.emote = EMOTE_TIME;
    world.events.push({ type: 'emote', id: a.id });
  }
  else a.emote = Math.max(0, a.emote - dt);

  let speed = 0;
  if (a.motion) {
    speed = a.motion.speed;
    if (a.motion.kind === 'burrow') { // 地中だけは自由に動ける。入力がなければその場にとどまる
      if (dir.x || dir.y) a.motion.dir = a.face = dir;
      else speed = 0;
    }
    dir = a.motion.dir;
  } else if (dir.x || dir.y) {
    a.moving = true;
    speed = (a.role === 'oni' ? TUNE.oniSpeed : world.mode === 'oni' ? TUNE.huntedSpeed : TUNE.runnerSpeed) * Math.min(1, Math.hypot(input.x, input.y));
    if (a.wobble > 0) speed *= 0.8;
    speed *= footing(a);
    if (a.seizing) speed *= FOULS.seize.drag;
    else if (input.dash && !a.exhausted) {
      a.dashing = true;
      speed *= TUNE.dashMul;
    }
  }
  if (a.dashing) {
    a.stamina = Math.max(0, a.stamina - SPEC.dashCost * a.perks.dash * dt);
    if (a.stamina === 0) a.exhausted = true;
  } else if (!a.motion && !a.seizing) { // 掴んでいる間は息が整わない
    a.stamina = Math.min(SPEC.staminaMax, a.stamina + (a.moving ? TUNE.staminaRegenMove : TUNE.staminaRegenIdle) * a.perks.regen * dt);
    if (a.stamina >= TUNE.exhaustedUntil) a.exhausted = false;
  }
  // 水たまりとワックスの床では急に止まれず、曲がれない
  const grip = (a.zone === 'puddle' || a.zone === 'wax') && !a.motion && !a.lock ? 1 - Math.exp(-3 * dt) : 1;
  a.vel = { x: a.vel.x + (dir.x * speed - a.vel.x) * grip, y: a.vel.y + (dir.y * speed - a.vel.y) * grip };
  const flow = driftOf(world, a);
  a.x += (a.vel.x + flow.x) * dt;
  a.y += (a.vel.y + flow.y) * dt;
  const push = collide(world, a);
  stepMotion(world, a, push, dt);
  stepTerrain(world, a, dir, push, dt);
}

// タッチは正規行為なので悪名は付かない。
function tag(world) {
  const oni = getOni(world);
  if (oni.lock || oni.seizing || oni.motion?.kind === 'burrow') return; // 掴んでいる間は手がふさがっていて、だれも捕まえられない
  const hit = taggable(world)
    .map((a) => ({ a, d: dist(a, oni) }))
    .filter(({ a, d }) => d <= TUNE.tagRange && level(a, oni))
    .sort((p, q) => p.d - q.d)[0];
  if (hit) world.capture(oni, hit.a);
}

// 捕獲の確定
function capture(world, oni, a) {
  creditTrickCatch(world, oni, a);
  a.caughtAt ??= SPEC.roundTime - world.timeLeft;
  world.events.push({ type: 'tag', id: a.id, by: oni.id, x: a.x, y: a.y, z: a.z });
  if (a.id === world.playerId) { // 成績はここで決まる。鬼は交代せず、残り時間は4体で続く
    world.fallen = summary(world, 'caught');
    sendOut(world, a);
    world.events.push({ type: 'fallen', id: a.id });
    return;
  }
  if (world.mode === 'oni') {
    sendOut(world, a);
    if (!world.actors.some((o) => o.role === 'runner')) finish(world, 'sweep');
    return;
  }
  // 鬼の交代
  oni.role = 'runner';
  a.role = 'oni';
  a.lured = null;
  if (a.lock?.kind !== 'penalty' || a.lock.left < TUNE.newOniFreeze) disable(world, a, 'count', TUNE.newOniFreeze);
  world.lastOniId = oni.id;
  world.noTagBack = TUNE.noTagBack + a.lock.left;
}

// ラウンドの成績
function summary(world, outcome) {
  const player = getPlayer(world);
  const runners = world.actors.filter((a) => a.id !== world.firstOniId);
  return {
    mode: world.mode, outcome,
    // 最初の逃走者5体のうち、プレイヤーより長く捕まらずにいる数 + 1
    rank: outcome === 'caught' ? 1 + runners.filter((a) => a !== player && a.caughtAt === null).length : 1,
    runners: runners.length,
    caught: runners.filter((a) => a.caughtAt !== null).length,
    survived: SPEC.roundTime - world.timeLeft,
    timeLeft: world.timeLeft,
    ...player.stats,
  };
}

// 場外に出たあとのことは、成績に響かない（次のラウンドへのうらみだけは、最後まで見る）
function finish(world, outcome) {
  world.phase = 'over';
  world.result = {
    ...(world.fallen ?? summary(world, outcome)),
    grudges: Object.fromEntries(world.actors.filter((a) => a.nextGrudge).map((a) => [a.id, a.nextGrudge])),
  };
  world.events.push({ type: 'over', outcome: world.result.outcome });
}
