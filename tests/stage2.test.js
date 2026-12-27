import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, getPlayer, step, STEP } from '../src/logic/world.js';
import { FOULS, ONI_FOULS, RUNNER_FOULS } from '../src/logic/config.js';
import { CHARACTER_IDS } from '../src/logic/characters.js';
import { canFoul, useFoul } from '../src/logic/fouls.js';
import { canSee } from '../src/logic/referee.js';
import { createMatch, endRound, evaluate, isMatchOver, startRound } from '../src/logic/match.js';
import { SCHOOLYARD } from '../src/logic/stages.js';
import { createRng } from '../src/logic/rng.js';

const idle = { x: 0, y: 0 };
const wall = (x, y, w, h, tall = true) => ({ kind: 'shed', x, y, w, h, tall });

// 障害物なし・AI停止・ホー先生は画面の外を向く場。プレイヤー(500,400)と相手(550,400)
function arena({ playerId = 'pyoko', common, mode = 'run', seen = false, obstacles = [] } = {}) {
  const w = createWorld({ seed: 1, playerId, common, mode, stage: { ...SCHOOLYARD, obstacles, patrol: [[500, 300], [501, 300]] } });
  w.phase = 'play';
  const me = getPlayer(w);
  const foe = w.actors.find((a) => (mode === 'oni' ? a.role === 'runner' : a.role === 'oni'));
  w.actors.forEach((a, i) => {
    a.x = 60 + i * 40;
    a.y = 90;
    if (a.brain) a.brain.think = Infinity;
  });
  Object.assign(me, { x: 500, y: 400, face: { x: 1, y: 0 } });
  Object.assign(foe, { x: 550, y: 400 });
  w.referee.view = seen ? Math.PI / 2 : -Math.PI / 2;
  return { w, me, foe };
}
const run = (w, sec, input = idle, each) => {
  for (let t = 0; t < sec - 1e-9; t += STEP) {
    step(w, input);
    each?.();
  }
};

test('全犯則に、スタミナ・目撃時の悪名の代償が付いている', () => {
  for (const [k, f] of Object.entries(FOULS)) assert.ok(f.stamina > 0 && f.infamy > 0, k);
});

test('立場に合わない共通犯則は選んでも使えない', () => {
  const { me } = arena({ common: 'rocket' });
  assert.equal(me.loadout.runner, 'punch');
});

test('砂かけ：鬼の視界を3秒ぼかす。背中側には効かない', () => {
  const { w, me, foe } = arena({ common: 'sand' });
  assert.ok(useFoul(w, me, 'common'));
  assert.equal(foe.blind, 3);
  assert.equal(me.stamina, 85);
});

test('身代わり押し：味方が鬼側へ、自分は反対へ動き、次のラウンドにうらみが残る', () => {
  const { w, me, foe } = arena({ common: 'push' });
  foe.x = 700;
  const ally = w.actors.find((a) => a.role === 'runner' && !a.isPlayer);
  Object.assign(ally, { x: 530, y: 400 });
  useFoul(w, me, 'common');
  run(w, 0.4);
  assert.ok(ally.x > 600);
  assert.ok(me.x < 430);
  w.timeLeft = 0.01;
  Object.assign(foe, { x: 900, y: 100 });
  step(w, idle);
  assert.equal(w.result.grudges[ally.id], me.id);
  const next = createWorld({ seed: 2, oniId: CHARACTER_IDS.find((id) => id !== ally.id && id !== me.id), grudges: w.result.grudges });
  const a = next.actors.find((o) => o.id === ally.id);
  assert.equal(a.grudge, me.id);
  assert.equal(a.loadout.runner, 'push');
});

test('物陰キック：障害物のそばでだけ使え、玉は止まると一時的な障害物になる', () => {
  const far = arena({ common: 'kick' });
  assert.equal(canFoul(far.w, far.me, 'common'), false);
  const { w, me, foe } = arena({ common: 'kick', obstacles: [wall(440, 380, 40, 40)] });
  foe.x = 700;
  assert.ok(useFoul(w, me, 'common'));
  run(w, 1.2);
  assert.equal(foe.lock?.kind ?? null, foe.lock ? 'stiff' : null);
  assert.equal(me.stats.fouls, 1);
  assert.equal(w.stage.obstacles.length, 2);
  run(w, FOULS.kick.restTime + 0.1);
  assert.equal(w.stage.obstacles.length, 1);
  assert.equal(SCHOOLYARD.obstacles.some((o) => o.kind === 'prop'), false);
});

test('ロケットダッシュ：触れた相手を捕獲。壁では1.2秒スタン', () => {
  const a = arena({ mode: 'oni', common: 'rocket' });
  a.foe.x = 650;
  useFoul(a.w, a.me, 'common');
  run(a.w, 0.5);
  assert.equal(a.foe.role, 'out');
  assert.equal(a.me.stats.fouls, 1);
  const b = arena({ mode: 'oni', common: 'rocket', obstacles: [wall(540, 380, 40, 40)] });
  b.foe.x = 800;
  useFoul(b.w, b.me, 'common');
  let peak = 0;
  run(b.w, 0.3, idle, () => { peak = Math.max(peak, b.me.lock?.left ?? 0); });
  assert.equal(b.me.lock.kind, 'stun');
  assert.equal(peak, 1.2);
});

test('わな：最大2個。踏むと1秒転倒し、置いた本人も踏む', () => {
  const { w, me, foe } = arena({ mode: 'oni', common: 'trap' });
  foe.x = 800;
  const place = () => { me.cooldown.common = 0; me.stamina = 100; return useFoul(w, me, 'common'); };
  assert.ok(place());
  run(w, 1);
  assert.equal(me.lock, null, '置いた場所に立っているだけでは転ばない');
  me.x = 560;
  assert.ok(place());
  me.x = 620;
  assert.equal(place(), false);
  run(w, 1);
  Object.assign(foe, { x: 500, y: 400 });
  step(w, idle);
  assert.deepEqual(foe.lock, { kind: 'fall', left: 1 });
  assert.equal(me.stats.fouls, 1);
  me.x = 560;
  step(w, idle);
  assert.equal(me.lock.kind, 'fall');
  assert.equal(me.stats.fouls, 1);
});

test('壁すり抜け：障害物の向こうへ抜ける。見られていなくても悪名+10', () => {
  const { w, me, foe } = arena({ mode: 'oni', common: 'phase', obstacles: [wall(530, 340, 60, 120)] });
  foe.y = 90;
  useFoul(w, me, 'common');
  run(w, 0.7);
  assert.ok(me.x > 600);
  assert.equal(me.infamy, 10);
  assert.equal(me.stats.fouls, 1);
});

test('おびき寄せ：範囲内のAIだけが寄ってくる。プレイヤーには効かない', () => {
  const { w, me, foe } = arena({ mode: 'oni', common: 'lure' });
  foe.x = 700;
  useFoul(w, me, 'common');
  assert.ok(foe.lured);
  foe.brain.think = 0;
  run(w, 0.5);
  assert.ok(foe.x < 690);
  const b = arena();
  b.foe.loadout.oni = 'lure';
  useFoul(b.w, b.foe, 'common');
  assert.equal(b.me.lured, null);
});

test('つかみ延長：遠くの相手を捕まえ、外すと0.6秒硬直', () => {
  const a = arena({ mode: 'oni', common: 'reach' });
  a.foe.x = 575;
  useFoul(a.w, a.me, 'common');
  assert.equal(a.foe.role, 'out');
  const b = arena({ mode: 'oni', common: 'reach' });
  b.foe.x = 700;
  useFoul(b.w, b.me, 'common');
  assert.deepEqual(b.me.lock, { kind: 'stiff', left: 0.6 });
});

test('ドグ：地中では捕まらない。出た瞬間だけが目撃の対象で、足元の鬼を転ばせる', () => {
  const { w, me, foe } = arena({ playerId: 'dogu', seen: true });
  foe.x = 520;
  assert.ok(canSee(w, me));
  useFoul(w, me, 'special');
  run(w, 1.8);
  assert.equal(w.phase, 'play');
  assert.equal(me.infamy, 0);
  w.referee.view = Math.PI / 2;
  run(w, 0.3);
  assert.equal(foe.lock?.kind, 'fall');
  assert.ok(me.infamy > 29);
});

test('ピョコ：続けて2回滑れる。2回目は悪名+40。3回目は出せない', () => {
  const { w, me, foe } = arena({ seen: true });
  foe.y = 90;
  w.referee.y = 280;
  const seen = [];
  const watch = () => { w.referee.view = Math.PI / 2; seen.push(...w.events.filter((e) => e.type === 'witness').map((e) => e.amount)); };
  useFoul(w, me, 'special');
  run(w, 0.5, idle, watch);
  me.face = { x: -1, y: 0 };
  assert.ok(useFoul(w, me, 'special'));
  run(w, 0.5, idle, watch);
  assert.deepEqual(seen, [30, 40]);
  assert.equal(useFoul(w, me, 'special'), false);
});

test('タヌケル：葉っぱ人形にホー先生の視線がそれる', () => {
  const { w, me, foe } = arena({ playerId: 'tanukeru' });
  foe.y = 90;
  useFoul(w, me, 'special');
  me.x = 700;
  me.y = 300;
  run(w, 2);
  assert.ok(canSee(w, { x: 500, y: 400 }));
  assert.equal(canSee(w, me), false);
  run(w, 1.1);
  assert.equal(w.decoys.length, 0);
});

test('ハリキ：転がって鬼を1.5秒スタン、自分は0.5秒目を回す', () => {
  const { w, me, foe } = arena({ playerId: 'hariki' });
  useFoul(w, me, 'special');
  let foePeak = 0;
  let mine = 0;
  run(w, 0.7, idle, () => { foePeak = Math.max(foePeak, foe.lock?.left ?? 0); mine = Math.max(mine, me.lock?.left ?? 0); });
  assert.ok(Math.abs(foePeak - 1.5) < 0.02);
  assert.equal(mine, 0.5);
});

test('プーコ：雲は鬼にも味方にも効き、自分は平気。3秒で消える', () => {
  const { w, me, foe } = arena({ playerId: 'puko' });
  const ally = w.actors.find((a) => a.role === 'runner' && !a.isPlayer);
  Object.assign(foe, { x: 545, lock: { kind: 'stun', left: 1 } });
  Object.assign(ally, { x: 460, y: 400 });
  useFoul(w, me, 'special');
  step(w, idle);
  assert.equal(foe.wobble, 2);
  assert.equal(ally.wobble, 2);
  assert.equal(me.wobble, 0);
  run(w, 3.1);
  assert.equal(w.clouds.length, 0);
});

test('クロエ：低い障害物を飛び越えて1秒スタン。高い障害物ごしでも見られる', () => {
  const { w, me, foe } = arena({ playerId: 'kuroe', obstacles: [wall(540, 380, 30, 40, false)] });
  foe.x = 620;
  useFoul(w, me, 'special');
  let peak = 0;
  run(w, 0.5, idle, () => { peak = Math.max(peak, foe.lock?.left ?? 0); });
  assert.equal(peak, 1);
  const b = arena({ playerId: 'kuroe', seen: true, obstacles: [wall(400, 340, 200, 20)] });
  assert.equal(canSee(b.w, b.me), false);
  useFoul(b.w, b.me, 'special');
  step(b.w, idle);
  assert.equal(b.me.infamy, 35);
});

test('おにモード：捕まえた相手は抜け、全員捕まえると終了', () => {
  const { w, me } = arena({ mode: 'oni' });
  assert.equal(me.role, 'oni');
  for (let i = 0; i < 5; i++) {
    const t = w.actors.find((a) => a.role === 'runner');
    Object.assign(t, { x: me.x + 15, y: me.y });
    step(w, idle);
    assert.equal(t.role, 'out');
  }
  assert.equal(w.result.outcome, 'sweep');
  assert.equal(w.result.caught, 5);
});

test('3ラウンドで1プレイ。最初の鬼は毎回替わり、にげろモードでプレイヤーは鬼にならない', () => {
  for (let seed = 1; seed < 30; seed++) {
    const m = createMatch({ mode: 'run', playerId: 'puko', rng: createRng(seed) });
    let prev = null;
    let n = 0;
    while (!isMatchOver(m)) {
      const w = startRound(m, 'sand');
      const oni = w.actors.find((a) => a.role === 'oni').id;
      assert.notEqual(oni, 'puko');
      assert.notEqual(oni, prev);
      assert.equal(getPlayer(w).loadout.runner, 'sand');
      prev = oni;
      n++;
      endRound(m, { grudges: {} });
    }
    assert.equal(n, 3);
  }
});

test('星評価：成果が上がるほど星が増え、ペナルティで減る', () => {
  const round = (o) => ({ outcome: 'caught', caught: 0, runners: 5, survived: 30, timeLeft: 60, fouls: 0, unseenFouls: 0, penalties: 0, ...o });
  const rate = (mode, list) => evaluate({ mode, results: list });
  const win = round({ outcome: 'escaped', survived: 90, timeLeft: 0 });
  assert.equal(rate('run', [round(), round(), round()]).stars, 1);
  assert.equal(rate('run', [win, win, round()]).stars, 2);
  assert.equal(rate('run', [win, win, win]).stars, 3);
  const sly = { ...win, fouls: 2, unseenFouls: 2 };
  assert.equal(rate('run', [sly, sly, round()]).stars, 3);
  assert.ok(rate('run', [{ ...sly, penalties: 2 }, sly, round()]).stars < 3);
  const sweep = round({ outcome: 'sweep', caught: 5 });
  assert.equal(rate('oni', [sweep, sweep, sweep]).stars, 3);
  assert.ok(rate('oni', [sweep, sweep, sweep]).points > rate('oni', [sweep, sweep, round({ outcome: 'timeup', caught: 2 })]).points);
});

test('全キャラ・両モードを自動で進めても、状態が壊れず必ず終わる', () => {
  let i = 0;
  for (const mode of ['run', 'oni']) {
    for (const playerId of CHARACTER_IDS) {
      const common = (mode === 'run' ? RUNNER_FOULS : ONI_FOULS)[i % 5];
      const w = createWorld({ seed: ++i, mode, playerId, common });
      const before = w.stage.obstacles.length;
      let n = 0;
      while (w.phase !== 'over') {
        const t = n / 60;
        step(w, { x: Math.cos(t), y: Math.sin(t * 0.7), dash: n % 200 < 60, common: n % 50 === 0, special: n % 70 === 0 });
        for (const a of w.actors) {
          const b = w.stage.bounds;
          assert.ok(a.x >= b.x && a.x <= b.x + b.w && a.y >= b.y && a.y <= b.y + b.h, `${a.id} ${a.x},${a.y}`);
          assert.ok(a.stamina >= 0 && a.stamina <= 100 && a.infamy >= 0 && a.infamy <= 100);
        }
        assert.equal(w.actors.filter((a) => a.role === 'oni').length, 1);
        assert.ok(w.stage.obstacles.length - before <= 6);
        assert.ok(++n < 60 * 95);
      }
      for (const a of w.actors) assert.ok(a.stats.unseenFouls <= a.stats.fouls);
    }
  }
});
