import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, getPlayer, step, STEP } from '../src/logic/world.js';
import { FOULS, REFEREE, SIDELINE, STRUGGLE, SPEC, TUNE } from '../src/logic/config.js';
import { canSee, stepInfamy, witness } from '../src/logic/referee.js';
import { useFoul } from '../src/logic/fouls.js';
import { pathClear } from '../src/logic/geometry.js';
import { SCHOOLYARD } from '../src/logic/stages.js';

const idle = { x: 0, y: 0 };

// 障害物なし・AI停止・ホー先生は隅で外を向く、という静かな場
function arena({ seen = false } = {}) {
  const w = createWorld({ seed: 1, stage: { ...SCHOOLYARD, obstacles: [], patrol: [[500, 300], [501, 300]] } });
  w.phase = 'play';
  const me = getPlayer(w);
  const oni = w.actors.find((a) => a.role === 'oni');
  w.actors.forEach((a, i) => {
    a.x = 60 + i * 40;
    a.y = 90;
    if (a.brain) a.brain.think = Infinity;
  });
  Object.assign(me, { x: 500, y: 400 });
  Object.assign(oni, { x: 550, y: 400 });
  w.referee.view = seen ? Math.PI / 2 : -Math.PI / 2;
  return { w, me, oni };
}
const run = (w, sec, input = idle) => { for (let t = 0; t < sec - 1e-9; t += STEP) step(w, input); };

// つかまれた相手が、もがかずに捕まるまで進める
const settle = (w) => {
  assert.ok(w.grab);
  w.grab.plan = Infinity;
  run(w, STRUGGLE.time + STEP);
};

test('パンチ命中：鬼が2秒スタン、スタミナ30消費、視界外なら悪名なし', () => {
  const { w, me, oni } = arena();
  useFoul(w, me, 'punch');
  assert.deepEqual(oni.lock, { kind: 'stun', left: 2 });
  assert.equal(me.stamina, 70);
  assert.equal(me.cooldown.punch, 3);
  assert.equal(me.infamy, 0);
  assert.equal(me.stats.unseenFouls, 1);
});

test('パンチ空振り：0.4秒硬直。見られていれば空振りでも悪名+35', () => {
  const { w, me, oni } = arena({ seen: true });
  oni.x = 800;
  useFoul(w, me, 'punch');
  assert.deepEqual(me.lock, { kind: 'stiff', left: 0.4 });
  assert.equal(me.infamy, 35);
  assert.equal(oni.lock, null);
});

test('スライディング：鬼を1.5秒転倒させる。曲がれず、壁では自分が0.8秒転倒', () => {
  const { w, me, oni } = arena();
  oni.x = 600;
  me.face = { x: 1, y: 0 };
  step(w, { x: 0, y: 0, foul: 'special' });
  assert.equal(me.stamina, 75);
  let peak = 0;
  for (let i = 0; i < 40; i++) {
    step(w, { x: 0, y: 1 });
    if (me.motion) assert.equal(me.y, 400);
    if (oni.lock) peak = Math.max(peak, oni.lock.left);
    if (!me.motion) break;
  }
  assert.ok(peak > 1.4 && oni.lock.kind === 'fall');

  const b = arena();
  b.me.x = b.w.stage.bounds.x + 40;
  b.me.face = { x: -1, y: 0 };
  step(b.w, { x: 0, y: 0, foul: 'special' });
  run(b.w, 0.2);
  assert.equal(b.me.lock?.kind, 'fall');
  assert.ok(b.me.lock.left <= FOULS.slide.wallFall);
});

test('スライディングは目撃されると悪名+30（1回だけ）', () => {
  const { w, me, oni } = arena({ seen: true });
  oni.x = 850;
  let n = 0;
  step(w, { x: 0, y: 0, foul: 'special' });
  for (let i = 0; i < 40; i++) {
    n += w.events.filter((e) => e.type === 'witness').length;
    step(w, idle);
  }
  assert.equal(n, 1);
  assert.ok(Math.abs(me.infamy - 30) < 1e-9);
});

test('悪名：3秒据え置き後に毎秒2減る', () => {
  const a = { infamy: 40, infamyHold: 3 };
  for (let i = 0; i < 180; i++) stepInfamy(a, STEP);
  assert.ok(Math.abs(a.infamy - 40) < 0.1);
  for (let i = 0; i < 300; i++) stepInfamy(a, STEP);
  assert.ok(Math.abs(a.infamy - 30) < 0.1);
});

test('悪名50でマーク、100で5秒足止めして30に戻る', () => {
  const { w, me } = arena({ seen: true });
  const foul = () => witness(w, me, { kind: 'punch', seen: false });
  foul();
  assert.equal(w.referee.markedId, null);
  foul();
  assert.equal(w.referee.markedId, me.id);
  foul();
  assert.deepEqual(me.lock, { kind: 'penalty', left: 5 });
  assert.equal(me.infamy, 30);
  assert.equal(w.referee.markedId, null);
  assert.equal(me.stats.penalties, 1);
});

test('マーク中、ホー先生は対象を視界に入れ続ける', () => {
  const { w, me, oni } = arena();
  oni.x = 850;
  w.referee.markedId = me.id;
  w.referee.markLeft = TUNE.markTime;
  run(w, 2);
  assert.ok(canSee(w, me));
});

test('視界は背の高い障害物でさえぎられ、低い障害物ではさえぎられない', () => {
  const { w, me } = arena({ seen: true });
  assert.ok(canSee(w, me));
  const o = { x: 460, y: 340, w: 80, h: 20, tall: true };
  w.stage.obstacles = [o];
  assert.ok(!canSee(w, me));
  o.tall = false;
  assert.ok(canSee(w, me));
  me.y = w.referee.y + REFEREE.viewRange + 1;
  assert.ok(!canSee(w, me));
});

test('タッチは悪名の対象外。AIが捕まると鬼が交代、プレイヤーが捕まると成績が決まる', () => {
  const { w, me, oni } = arena({ seen: true });
  me.x = 800;
  const prey = w.actors.find((a) => a.role === 'runner' && !a.isPlayer);
  Object.assign(prey, { x: oni.x + 20, y: oni.y });
  step(w, idle);
  settle(w);
  assert.equal(prey.role, 'oni');
  assert.equal(oni.role, 'runner');
  assert.equal(oni.infamy, 0);
  assert.equal(w.actors.filter((a) => a.role === 'oni').length, 1);

  const b = arena();
  b.me.x = b.oni.x - 20;
  step(b.w, idle);
  assert.equal(b.w.phase, 'play', 'あがく時間がある');
  settle(b.w);
  assert.equal(b.w.fallen.outcome, 'caught');
  assert.deepEqual([b.me.role, b.w.phase], ['out', 'play'], '残り時間は場外から続く');
});

test('行動不能の鬼はタッチできない', () => {
  for (const kind of ['stun', 'fall', 'penalty']) {
    const { w, me, oni } = arena();
    me.x = oni.x - 20;
    oni.lock = { kind, left: 1 };
    step(w, idle);
    assert.equal(w.phase, 'play');
  }
});

test('ダッシュは毎秒20消費', () => {
  const { w, me, oni } = arena();
  oni.lock = { kind: 'stun', left: 99 };
  run(w, 1, { x: -1, y: 0, dash: true });
  assert.ok(Math.abs(me.stamina - 80) < 0.5);
});

test('鬼が動き出してから90秒で逃げ切り', () => {
  const { w, me } = arena();
  w.phase = 'countdown';
  me.x = 850;
  w.actors.find((a) => a.role === 'oni').y = 480;
  let play = 0;
  while (w.phase !== 'over') {
    if (w.phase === 'play') play += STEP;
    step(w, idle);
  }
  assert.equal(w.result.outcome, 'escaped');
  assert.ok(Math.abs(play - 90) < 0.05);
});

test('校庭：出現位置と巡回路が障害物に重ならない', () => {
  const s = SCHOOLYARD;
  const pts = s.patrol.map(([x, y]) => ({ x, y }));
  pts.forEach((p, i) => assert.ok(pathClear(s, p, pts[(i + 1) % pts.length], TUNE.radius - 1), `巡回路 ${i}`));
  for (const [x, y] of s.spawns) assert.ok(pathClear(s, { x, y }, { x: x + 1, y }, TUNE.radius), `出現 ${x},${y}`);
});

test('AIだけで多数回進めても、鬼は常に1体、位置は枠内、必ず終わる', () => {
  for (let seed = 1; seed <= 15; seed++) {
    const w = createWorld({ seed });
    let steps = 0;
    while (w.phase !== 'over') {
      const t = steps / 60;
      step(w, { x: Math.cos(t), y: Math.sin(t * 0.7), dash: true });
      assert.equal(w.actors.filter((a) => a.role === 'oni').length, 1);
      for (const a of w.actors) {
        const b = w.stage.bounds;
        assert.ok(a.x >= b.x && a.x <= b.x + b.w && (a.role === 'out' ? a.y === b.y - SIDELINE.gap : a.y >= b.y && a.y <= b.y + b.h));
        assert.ok(a.stamina >= 0 && a.stamina <= 100 && a.infamy >= 0 && a.infamy <= 100);
      }
      assert.ok(++steps < 60 * 95);
    }
  }
});
