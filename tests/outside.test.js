// 場外からの投げ込み（sideline.js）と、落ちた小物を拾って投げる仕組み（trinkets.js）
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, getPlayer, step, STEP } from '../src/logic/world.js';
import { FOULS, LOBS, SIDELINE as S, SPEC, TRINKET as T, TUNE } from '../src/logic/config.js';
import { canFoul, slotKind, useFoul } from '../src/logic/fouls.js';
import { aimLob, lobKind, sendOut } from '../src/logic/sideline.js';
import { pathClear } from '../src/logic/geometry.js';
import { SCHOOLYARD, STAGES, STAGE_IDS } from '../src/logic/stages.js';
import { createMatch, endRound, evaluate, startRound } from '../src/logic/match.js';
import { ACCESSORIES, HANKY, trinketOf, trinketParts } from '../src/view/cosmetics.js';

const idle = { x: 0, y: 0 };
const G = { ...idle, foul: 'seize' };

// 障害物なし・AI停止・ホー先生は (500,300) で外（北）向き。プレイヤー(500,400)
function arena({ mode = 'run', seen = false } = {}) {
  const w = createWorld({ seed: 1, mode, stage: { ...SCHOOLYARD, obstacles: [], zones: [], patrol: [[500, 300], [501, 300]] } });
  w.phase = 'play';
  const me = getPlayer(w);
  w.actors.forEach((a, i) => {
    Object.assign(a, { x: 60 + i * 40, y: 490, z: 0, air: false });
    if (a.brain) a.brain.think = Infinity;
  });
  Object.assign(me, { x: 500, y: 400, face: { x: 1, y: 0 } });
  w.referee.view = seen ? Math.PI / 2 : -Math.PI / 2;
  const oni = w.actors.find((a) => a.role === 'oni');
  const ally = w.actors.find((a) => a.role === 'runner' && a !== me);
  return { w, me, oni, ally };
}
function run(w, sec, input = idle) {
  const events = [];
  for (let t = 0; t < sec - 1e-9 && w.phase === 'play'; t += STEP) {
    step(w, input);
    events.push(...w.events);
  }
  return events;
}
const count = (events, type, kind) => events.filter((e) => e.type === type && (!kind || e.kind === kind)).length;

// にげろモードでプレイヤーが捕まったところ
function caught(o) {
  const a = arena(o);
  Object.assign(a.oni, { x: 520, y: 400 });
  a.me.lock = { kind: 'fall', left: 1 };
  step(a.w, idle);
  assert.equal(a.me.role, 'out');
  Object.assign(a.oni, { x: 500, y: 300 });
  return a;
}
const throwAt = (a, target) => ({ ...idle, foul: 'lob', aim: { x: (target.x - a.x) / Math.hypot(target.x - a.x, target.y - a.y), y: (target.y - a.y) / Math.hypot(target.x - a.x, target.y - a.y) } });

/* ---- 場外 ---- */

test('場外：プレイヤーが捕まってもラウンドは続き、成績は捕まった時点で固まる。鬼は交代しない', () => {
  const { w, me, oni } = caught();
  assert.deepEqual([w.phase, w.result, oni.role], ['play', null, 'oni']);
  const at = { ...w.fallen };
  me.stats.penalties += 1; // 場外での出来事は響かない
  me.stats.fouls += 3;
  run(w, 5);
  step(w, { ...idle, skip: true });
  assert.equal(w.phase, 'over');
  const { grudges, ...rest } = w.result;
  assert.deepEqual(rest, at);
  assert.deepEqual([rest.outcome, rest.rank], ['caught', 5]);
  const b = caught();
  run(b.w, SPEC.roundTime + 1);
  assert.deepEqual([b.w.phase, b.w.result.outcome], ['over', 'caught'], '残り時間が過ぎても、逃げ切りにはならない');
});

test('場外：捕まる前に「次へ」を押しても、何も起きない', () => {
  const { w } = arena();
  run(w, 0.2, { ...idle, skip: true });
  assert.equal(w.phase, 'play');
});

test('場外：柵に沿って左右にだけ動ける。投げ込み以外の反則は使えない', () => {
  const { w, me } = caught();
  me.cooldown.lob = 0;
  const y = me.y;
  assert.equal(y, w.stage.bounds.y - S.gap);
  const x = me.x;
  run(w, 1, { x: 1, y: 1 });
  assert.ok(Math.abs(me.x - x - S.speed) < 4 && me.y === y);
  run(w, 9, { x: 1, y: 0 });
  assert.ok(me.x <= w.stage.bounds.x + w.stage.bounds.w);
  for (const slot of ['punch', 'slide', 'sand', 'special', 'taunt', 'seize']) assert.equal(canFoul(w, me, slot), false, slot);
  assert.ok(canFoul(w, me, 'lob'));
});

test('場外：紙玉は一瞬よろけるだけ。黒板消しは周りがふらつく。交互に投げる', () => {
  const { w, me, oni, ally } = caught();
  me.cooldown.lob = 0;
  assert.equal(lobKind(me), 'paper');
  step(w, throwAt(me, oni));
  assert.deepEqual([w.lobs.length, me.lobs, lobKind(me)], [1, S.max - 1, 'eraser']);
  const flight = w.lobs[0].time;
  run(w, flight + STEP);
  assert.equal(oni.lock.kind, 'stiff');
  assert.ok(oni.lock.left <= LOBS.paper.stagger);
  run(w, LOBS.paper.stagger + 0.05);
  assert.equal(oni.lock, null);
  run(w, S.spare + 1);
  Object.assign(ally, { x: oni.x + 25, y: oni.y });
  w.noTagBack = 99;
  ally.slippery = 99;
  me.stamina = 100;
  step(w, throwAt(me, oni));
  run(w, w.lobs[0].time + STEP);
  assert.ok(oni.wobble > 0 && ally.wobble > 0);
  assert.deepEqual([oni.lock, ally.lock], [null, null]);
});

test('場外：歯止め（待ち時間・回数・同じ相手への間隔）', () => {
  const { w, me, oni } = caught();
  assert.equal(canFoul(w, me, 'lob'), false, '出てすぐは投げられない');
  oni.brain.think = Infinity;
  const events = run(w, 80, throwAt(me, oni));
  const n = count(events, 'foul', 'lob');
  assert.ok(n <= S.max && n >= S.max - 1, `${n}`);
  me.lobs = 0;
  me.cooldown.lob = 0;
  assert.equal(canFoul(w, me, 'lob'), false);
  const b = caught();
  b.me.cooldown.lob = 0;
  b.oni.heckled = S.spare;
  step(b.w, throwAt(b.me, b.oni));
  const hits = count(run(b.w, 2), 'hit', 'lob');
  assert.equal(hits, 0, '当たったばかりの相手には効かない');
});

test('場外：つかみ合い・転倒・地中の相手には当たらないので、捕獲は止められない', () => {
  for (const kind of ['grab', 'held', 'fall', 'stun', 'penalty', 'seized']) {
    const { w, me, ally } = caught();
    me.cooldown.lob = 0;
    Object.assign(ally, { x: 480, y: 250, lock: { kind, left: 99 } });
    step(w, throwAt(me, ally));
    run(w, 1.6);
    assert.equal(ally.lock.kind, kind);
    assert.equal(ally.heckled, 0);
  }
});

test('場外：先生に見られると悪名。マークはされず、100で退場ペナルティの間は投げられない', () => {
  for (const seen of [false, true]) {
    const { w, me, oni } = caught({ seen: false });
    me.cooldown.lob = 0;
    me.infamy = 60;
    w.referee.view = seen ? Math.atan2(me.y - w.referee.y, me.x - w.referee.x) : Math.PI / 2;
    useFoul(w, me, 'lob');
    assert.equal(me.infamy, seen ? 60 + FOULS.lob.infamy : 60);
    assert.equal(w.referee.markedId, null);
    assert.ok(oni);
    if (!seen) continue;
    me.infamy = 95;
    me.cooldown.lob = 0;
    me.stamina = 100;
    useFoul(w, me, 'lob');
    assert.equal(me.lock.kind, 'penalty');
    me.cooldown.lob = 0;
    assert.equal(canFoul(w, me, 'lob'), false);
  }
});

test('場外：マーク中に捕まると、先生のマークは解ける', () => {
  const { w, ally } = arena({ mode: 'oni' });
  Object.assign(w.referee, { markedId: ally.id, markLeft: 5 });
  sendOut(w, ally);
  assert.equal(w.referee.markedId, null);
});

test('場外：向きの先に相手がいればその走る先、いなければ決まった距離を狙い、必ず場内に落ちる', () => {
  const { w, me, oni } = caught();
  oni.vel = { x: 100, y: 0 };
  me.face = throwAt(me, oni).aim;
  const a = aimLob(w, me);
  assert.equal(a.target, oni);
  assert.ok(a.x > oni.x + 50);
  me.face = { x: 0, y: -1 };
  const c = aimLob(w, me);
  const b = w.stage.bounds;
  assert.equal(c.target, null);
  assert.ok(c.y >= b.y && c.x >= b.x);
});

test('場外：捕まったAIも同じ仕組みで投げ込む。間隔・回数・悪名の扱いは同じで、必ず終わる', () => {
  let lobs = 0;
  let hits = 0;
  let marks = 0;
  for (const [i, id] of STAGE_IDS.entries()) {
    for (let seed = 1; seed <= 4; seed++) {
      const w = createWorld({ seed: seed * 7 + i, mode: 'oni', stage: STAGES[id] });
      const outs = w.actors.filter((a) => a.role === 'runner').slice(0, 3);
      for (const a of outs) sendOut(w, a);
      let last = -Infinity;
      while (w.phase !== 'over') {
        step(w, idle);
        for (const e of w.events) {
          if (e.type === 'foul' && e.kind === 'lob') {
            lobs++;
            assert.ok(w.clock - last >= S.between - 2 * STEP, '間隔');
            last = w.clock;
          }
          if (e.type === 'hit' && e.kind === 'lob') hits++;
          if (e.type === 'mark' && outs.some((a) => a.id === e.id)) marks++;
        }
        for (const p of w.lobs) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.left));
      }
      for (const a of outs) assert.ok(a.lobs >= 0 && a.lobs < S.max);
    }
  }
  assert.ok(lobs > 60 && hits > 5, `${lobs} ${hits}`);
  assert.equal(marks, 0);
});

test('場外：投げ込みは、星・スコア・ギミック技に数えない', () => {
  const { w, me, oni } = caught();
  me.cooldown.lob = 0;
  const before = { ...me.stats };
  step(w, throwAt(me, oni));
  run(w, 2);
  assert.deepEqual(me.stats, before);
  const m = createMatch({ mode: 'run', playerId: 'pyoko', rng: () => 0.3 });
  step(w, { ...idle, skip: true });
  for (let i = 0; i < 3; i++) endRound(m, w.result);
  assert.equal(evaluate(m).won, 0);
});

/* ---- 小物 ---- */

// ally の小物を落とす
function dropped(o) {
  const a = arena(o);
  a.w.dice = () => 0; // 必ず落ちる。落ちる向きは +x
  Object.assign(a.ally, { x: 500, y: 430, lock: { kind: 'stun', left: 1 } });
  const events = run(a.w, STEP);
  return { ...a, events };
}

test('小物：気絶・転倒で落ち、短い目回り・硬直・退場では落ちない。1人1つ、1回の転倒で抽選は1度', () => {
  for (const [lock, falls] of [[{ kind: 'stun', left: 2 }, 1], [{ kind: 'fall', left: 0.8 }, 1], [{ kind: 'stun', left: 0.5 }, 0], [{ kind: 'stiff', left: 2 }, 0], [{ kind: 'penalty', left: 5 }, 0]]) {
    const { w, ally } = arena();
    w.dice = () => 0;
    ally.lock = { ...lock };
    assert.equal(count(run(w, 0.5), 'spill'), falls, JSON.stringify(lock));
    assert.equal(ally.bare, Boolean(falls));
    ally.lock = null;
    run(w, 0.1);
    ally.lock = { kind: 'fall', left: 2 };
    assert.equal(count(run(w, 0.2), 'spill'), falls ? 0 : 1, 'もう持っていなければ落ちない');
  }
  const { w, ally } = arena();
  let asked = 0;
  w.dice = () => { asked++; return 0.99; };
  ally.lock = { kind: 'fall', left: 1 };
  assert.equal(count(run(w, 1), 'spill'), 0);
  assert.equal(asked, 1);
});

test('小物：殴る・投げるで倒された相手からも落ちる', () => {
  const { w, me, ally } = arena();
  w.dice = () => 0;
  Object.assign(ally, { x: 540, y: 400 });
  useFoul(w, me, 'punch');
  assert.equal(count(run(w, STEP), 'spill'), 1);
});

test('小物：「掴む」のボタンで拾い、もう一度で投げる。拾うのは反則ではない', () => {
  const { w, me, ally } = dropped({ seen: true });
  assert.equal(w.trinkets.length, 1);
  Object.assign(ally, { x: 600, y: 400, lock: null, guard: 0 });
  Object.assign(w.trinkets[0], { x: 500, y: 415 });
  assert.equal(slotKind(w, me, 'seize'), 'pickup');
  const stamina = me.stamina;
  step(w, G);
  assert.deepEqual([me.holding, w.trinkets.length, me.infamy], [ally.id, 0, 0]);
  assert.ok(me.stamina >= stamina);
  assert.equal(slotKind(w, me, 'seize'), 'pitch');
  me.face = { x: 1, y: 0 };
  step(w, G);
  assert.equal(me.holding, null);
  assert.equal(me.infamy, FOULS.pitch.infamy, '投げるのは反則');
  const events = run(w, 0.35);
  assert.equal(count(events, 'hit', 'pitch'), 1);
  assert.equal(ally.lock.kind, 'stiff');
  assert.ok(ally.lock.left <= FOULS.pitch.stagger);
  assert.deepEqual([me.stats.fouls, me.stats.unseenFouls], [0, 0], '評価には数えない');
  assert.equal(w.trinkets.length, 1, '当たった所に落ち、また拾える');
  assert.ok(!w.trinkets[0].foul);
});

test('小物：掴める相手が正面にいれば掴むのが先。掴めない間は拾う', () => {
  const { w, me, ally } = dropped();
  Object.assign(ally, { x: 530, y: 400, lock: null, guard: 0 });
  Object.assign(w.trinkets[0], { x: 500, y: 415 });
  assert.equal(slotKind(w, me, 'seize'), 'seize');
  me.cooldown.seize = 2;
  assert.equal(slotKind(w, me, 'seize'), 'pickup');
});

test('小物：持っている間も走れて反則も使えるが、倒れると手放す。掴むことはできない', () => {
  const { w, me, ally, oni } = dropped();
  Object.assign(w.trinkets[0], { x: 500, y: 415 });
  Object.assign(ally, { x: 700, y: 490 });
  step(w, G);
  assert.ok(me.holding);
  assert.ok(canFoul(w, me, 'punch'));
  Object.assign(oni, { x: 530, y: 400 });
  w.noTagBack = 0;
  me.slippery = 9;
  assert.equal(slotKind(w, me, 'seize'), 'pitch');
  me.lock = { kind: 'fall', left: 1 };
  run(w, 0.1);
  assert.equal(me.holding, null);
  assert.ok(w.trinkets.some((t) => t.owner === ally.id));
});

test('小物：投げた物は壁で止まり、倒れている相手・つかみ合いの相手には効かない', () => {
  const { w, me, ally } = dropped();
  w.trinkets = [];
  me.holding = ally.id;
  for (const kind of ['fall', 'held', 'grab']) {
    Object.assign(ally, { x: 580, y: 400, lock: { kind, left: 9 } });
    me.holding = ally.id;
    useFoul(w, me, 'seize');
    run(w, 0.6);
    assert.equal(ally.lock.kind, kind);
  }
  ally.lock = null;
  w.trinkets = [];
  w.stage.obstacles.push({ kind: 'shed', x: 540, y: 300, w: 10, h: 200, tall: true });
  me.holding = ally.id;
  useFoul(w, me, 'seize');
  run(w, 0.6);
  assert.ok(w.trinkets[0].x < 540);
  assert.equal(ally.lock, null);
});

test('小物：場外に出た者の手からは落ち、次のラウンドには全員が持ち直している', () => {
  const { w, ally } = arena({ mode: 'oni' });
  ally.holding = 'dogu';
  sendOut(w, ally);
  assert.deepEqual([ally.holding, w.trinkets.length], [null, 1]);
  const m = createMatch({ mode: 'run', playerId: 'pyoko', rng: () => 0.3 });
  const next = startRound(m);
  assert.ok(next.actors.every((a) => !a.bare && !a.holding) && next.trinkets.length === 0);
});

test('小物：AIも拾って投げる。どのステージでも、手の届く所に落ち、数が増えない', () => {
  const t = { spill: 0, pickup: 0, foul: 0, hit: 0 };
  for (const [i, id] of STAGE_IDS.entries()) {
    for (let seed = 1; seed <= 8; seed++) {
      const w = createWorld({ seed: seed + i * 50, mode: seed % 2 ? 'run' : 'oni', stage: STAGES[id] });
      getPlayer(w).slippery = 0;
      while (w.phase !== 'over') {
        step(w, idle);
        for (const e of w.events) if (e.type in t && (!e.kind || e.kind === 'pitch')) t[e.type]++;
        const owners = [...w.trinkets.map((o) => o.owner), ...w.actors.filter((a) => a.holding).map((a) => a.holding)];
        assert.equal(new Set(owners).size, owners.length);
        assert.deepEqual([...owners].sort(), w.actors.filter((a) => a.bare).map((a) => a.id).sort());
        for (const o of w.trinkets) if (!o.foul) assert.ok(pathClear({ obstacles: w.stage.obstacles.filter((q) => q.tall && q.kind !== 'prop') }, o, { x: o.x + 0.01, y: o.y }, 0));
      }
    }
  }
  assert.ok(t.spill > 10 && t.pickup > 2 && t.foul > 1, JSON.stringify(t));
});

test('小物の形：付けている飾りがそのまま落ち、何も付けていなければハンカチ。どれも形がある', () => {
  assert.equal(trinketOf({ accessory: 'none' }), HANKY);
  assert.equal(trinketOf(undefined), HANKY);
  for (const a of ACCESSORIES) assert.ok(trinketParts(trinketOf({ accessory: a.id })).length > 0, a.id);
});

test('小物と投げ込みの反則は、足元の高さや待ち時間などの値がそろっている', () => {
  assert.ok(FOULS.pitch.unscored && FOULS.lob.unscored);
  assert.ok(FOULS.pitch.stagger < FOULS.kick.stagger && LOBS.paper.stagger < FOULS.kick.stagger, '既存の一番軽いよろけより短い');
  assert.ok(T.reach > TUNE.radius);
});
