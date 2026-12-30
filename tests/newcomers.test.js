// 犬と猫の固有反則と、8体から6体が出る顔ぶれ
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, getPlayer, step, STEP } from '../src/logic/world.js';
import { FOULS } from '../src/logic/config.js';
import { CAST, CHARACTERS, CHARACTER_IDS, castOf } from '../src/logic/characters.js';
import { canFoul, useFoul } from '../src/logic/fouls.js';
import { createMatch, endRound, isMatchOver, startRound } from '../src/logic/match.js';
import { SCHOOLYARD } from '../src/logic/stages.js';
import { createRng } from '../src/logic/rng.js';

const idle = { x: 0, y: 0 };
function arena({ playerId, mode = 'run', seen = false, obstacles = [] }) {
  const w = createWorld({ seed: 1, playerId, mode, stage: { ...SCHOOLYARD, obstacles, patrol: [[500, 300], [501, 300]] } });
  w.phase = 'play';
  const me = getPlayer(w);
  const foes = w.actors.filter((a) => (mode === 'oni' ? a.role === 'runner' : a.role === 'oni'));
  w.actors.forEach((a, i) => { Object.assign(a, { x: 60 + i * 40, y: 90 }); if (a.brain) a.brain.think = Infinity; });
  Object.assign(me, { x: 500, y: 400, face: { x: 1, y: 0 } });
  Object.assign(foes[0], { x: 550, y: 400 });
  w.referee.view = seen ? Math.PI / 2 : -Math.PI / 2;
  return { w, me, foe: foes[0], foes };
}
const run = (w, sec, each) => { for (let t = 0; t < sec - 1e-9; t += STEP) { step(w, idle); each?.(); } };

test('大ぼえ：近くの相手だけを0.9秒すくませる。壁ごしでも届き、味方には効かない。見られなくても悪名+10', () => {
  const { w, me, foe } = arena({ playerId: 'wafuru', obstacles: [{ kind: 'shed', x: 520, y: 340, w: 12, h: 120, tall: true }] });
  const ally = w.actors.find((a) => a.role === 'runner' && a !== me);
  Object.assign(ally, { x: 460, y: 400 });
  assert.ok(useFoul(w, me, 'special'));
  assert.deepEqual(foe.lock, { kind: 'stiff', left: FOULS.bark.stun });
  assert.equal(ally.lock, null);
  assert.equal(me.lock, null);
  assert.equal(me.stamina, 100 - FOULS.bark.stamina);
  assert.equal(me.infamy, FOULS.bark.unseenInfamy);
  assert.deepEqual([me.stats.fouls, me.stats.unseenFouls], [1, 1]);
  assert.equal(canFoul(w, me, 'special'), false); // 連発できない
});

test('大ぼえ：見られたら悪名+30だけ（声の分は重ねない）。だれにも届かなければ、自分が固まる', () => {
  const a = arena({ playerId: 'wafuru', seen: true });
  useFoul(a.w, a.me, 'special');
  assert.equal(a.me.infamy, FOULS.bark.infamy);
  const b = arena({ playerId: 'wafuru' });
  b.foe.x = 500 + FOULS.bark.range + 5;
  useFoul(b.w, b.me, 'special');
  assert.equal(b.foe.lock, null);
  assert.deepEqual([b.me.lock.kind, b.me.lock.left, b.me.stats.fouls], ['stiff', FOULS.bark.missStiff, 0]);
});

test('大ぼえ：鬼が使うと、範囲の逃走者が全員すくむ。ただし、つかんだ後のあがきは残る', () => {
  const { w, me, foes } = arena({ playerId: 'wafuru', mode: 'oni' });
  Object.assign(foes[1], { x: 500, y: 460 });
  useFoul(w, me, 'special');
  assert.deepEqual(foes.map((o) => o.lock?.kind ?? null), ['stiff', 'stiff', null, null, null]);
  assert.equal(me.stats.fouls, 1); // 何体に効いても、成功は1回
  me.x = 540;
  step(w, idle);
  assert.equal(w.grab?.preyId, foes[0].id);
});

test('ねこだまし：目の前の1体を0.5秒すくませて目をくらませ、自分は後ろへ跳びのく', () => {
  const { w, me, foe } = arena({ playerId: 'myaro' });
  assert.ok(useFoul(w, me, 'special'));
  assert.deepEqual([foe.lock.kind, foe.lock.left, foe.blind], ['stiff', FOULS.feint.stun, FOULS.feint.blind]);
  run(w, 0.3);
  assert.ok(me.x < 440, `${me.x}`);
  assert.equal(me.motion, null);
  assert.deepEqual([me.stats.fouls, me.stats.unseenFouls, me.infamy], [1, 1, 0]);
});

test('ねこだまし：後ろの相手・壁の向こうには効かず、外すと固まる。鬼が使ったときは跳びのかない', () => {
  const back = arena({ playerId: 'myaro' });
  back.me.face = { x: -1, y: 0 };
  useFoul(back.w, back.me, 'special');
  assert.deepEqual([back.foe.lock, back.me.lock.kind], [null, 'stiff']);
  const wall = arena({ playerId: 'myaro', obstacles: [{ kind: 'shed', x: 520, y: 340, w: 12, h: 120, tall: true }] });
  useFoul(wall.w, wall.me, 'special');
  assert.equal(wall.foe.lock, null);
  const oni = arena({ playerId: 'myaro', mode: 'oni' });
  useFoul(oni.w, oni.me, 'special');
  assert.deepEqual([oni.foe.lock.kind, oni.me.motion, oni.me.lock], ['stiff', null, null]);
});

test('新しい固有反則にも、スタミナ・目撃時の悪名・失敗時の硬直の代償がそろう', () => {
  for (const id of ['wafuru', 'myaro']) {
    const f = FOULS[CHARACTERS[id].signature];
    assert.ok(f.side === 'any' && f.stamina > 0 && f.infamy > 0 && f.missStiff > 0 && f.cooldown > 0, id);
  }
});

test('顔ぶれ：いつも6体で、プレイヤーと予告した鬼が必ず入り、3ラウンドの間は変わらない', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 120; seed++) {
    const playerId = CHARACTER_IDS[seed % CHARACTER_IDS.length];
    const firstOniId = CHARACTER_IDS[(seed * 5 + 1) % CHARACTER_IDS.length];
    const mode = seed % 3 ? 'run' : 'oni';
    const m = createMatch({ mode, playerId, firstOniId, rng: createRng(seed) });
    const casts = [];
    while (!isMatchOver(m)) {
      const w = startRound(m);
      const ids = w.actors.map((a) => a.id);
      assert.equal(new Set(ids).size, CAST);
      assert.ok(ids.includes(playerId));
      if (mode === 'run' && !casts.length && firstOniId !== playerId) assert.equal(w.actors.find((a) => a.role === 'oni').id, firstOniId);
      casts.push(ids.join());
      endRound(m, { grudges: {} });
    }
    assert.equal(new Set(casts).size, 1);
    assert.ok(m.cast.includes(m.nextOniId));
    for (const id of m.cast) if (id !== playerId) seen.add(`${playerId}/${id}`);
  }
  assert.equal(seen.size, CHARACTER_IDS.length * (CHARACTER_IDS.length - 1)); // だれとでも当たる
  assert.equal(castOf(['myaro', 'wafuru', null]).length, CAST);
});

test('AI：犬も猫も、自分の固有反則を実際に使い、当てる', () => {
  const hits = { bark: 0, feint: 0 };
  for (let seed = 1; seed <= 40; seed++) {
    const w = createWorld({ seed, playerId: 'pyoko', cast: ['pyoko', 'dogu', 'hariki', 'puko', 'wafuru', 'myaro'], mode: 'run' });
    while (w.phase !== 'over') {
      step(w, { ...idle, skip: true });
      for (const e of w.events) if (e.type === 'hit' && e.kind in hits) hits[e.kind]++;
    }
    if (hits.bark && hits.feint) break;
  }
  assert.ok(hits.bark > 0 && hits.feint > 0, JSON.stringify(hits));
});
