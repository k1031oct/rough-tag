// 掴む（seize.js）と、ギミック技（tricks.js）
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, getPlayer, step, STEP } from '../src/logic/world.js';
import { FOULS, STRUGGLE, TRICKS, TRICK_RULE as R, TUNE } from '../src/logic/config.js';
import { canFoul, useFoul } from '../src/logic/fouls.js';
import { heldBy, holderOf } from '../src/logic/seize.js';
import { award } from '../src/logic/tricks.js';
import { inRect } from '../src/logic/geometry.js';
import { aiInput, createBrain } from '../src/logic/ai.js';
import { CHARACTERS } from '../src/logic/characters.js';
import { evaluate } from '../src/logic/match.js';
import { GYM, PARK, SCHOOLYARD, STAGES } from '../src/logic/stages.js';
import { payout } from '../src/meta/economy.js';

const idle = { x: 0, y: 0 };
const G = { ...idle, foul: 'seize' };
const S = FOULS.seize;

// AI停止・ホー先生は北向き。プレイヤー(500,400)。base を渡すと、そのステージの部品をそのまま使う
function arena({ mode = 'run', seen = false, obstacles = [], zones = [], base = null } = {}) {
  const stage = { ...(base ?? { ...SCHOOLYARD, obstacles, zones }), patrol: base ? [[30, 80], [31, 80]] : [[500, 300], [501, 300]] };
  const w = createWorld({ seed: 1, mode, stage });
  w.phase = 'play';
  const me = getPlayer(w);
  w.actors.forEach((a, i) => {
    Object.assign(a, { x: 60 + i * 40, y: 90, z: 0, air: false });
    if (a.brain) a.brain.think = Infinity;
  });
  const oni = w.actors.find((a) => a.role === 'oni');
  const ally = w.actors.find((a) => a.role === 'runner' && a !== me);
  Object.assign(me, { x: 500, y: 400, face: { x: 1, y: 0 } });
  w.referee.view = seen ? Math.PI / 2 : -Math.PI / 2;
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
const place = (a, x, y, more = {}) => Object.assign(a, { x, y, ...more });
const tricks = (events, a) => events.filter((e) => e.type === 'trick' && e.id === a.id).map((e) => e.kind);

test('掴む：相手は動けず、引きずられてついてくる。掴んだ側は遅くなり、ほかの反則・ダッシュ・ジャンプはできない', () => {
  const { w, me, ally } = arena();
  place(ally, 535, 400);
  step(w, G);
  assert.equal(heldBy(w, me), ally);
  assert.equal(holderOf(w, ally), me);
  assert.equal(ally.lock.kind, 'seized');
  assert.equal(me.stamina, 100 - S.stamina);
  for (const slot of ['punch', 'slide', 'sand', 'special', 'taunt']) assert.equal(canFoul(w, me, slot), false, slot);
  const x = me.x;
  run(w, 0.5, { x: -1, y: 0, dash: true, jump: true });
  assert.ok(Math.abs(x - me.x - TUNE.runnerSpeed * S.drag * 0.5) < 3);
  assert.equal(me.air, false);
  assert.ok(Math.abs(ally.x - (me.x - S.gap)) < 3, '向いた方の目の前に来る');
  assert.equal(me.stamina, 100 - S.stamina, '掴んでいる間は回復しない');
});

test('掴む：空振りは硬直。届かない・壁ごし・後ろ・高さ違い・起き上がり直後の相手は掴めない', () => {
  const wall = { kind: 'shed', x: 513, y: 300, w: 6, h: 200, tall: true };
  for (const [o, spot] of [[{}, { x: 500 + S.range + 3 }], [{ obstacles: [wall] }, { x: 533 }], [{}, { x: 465 }], [{}, { x: 530, z: 40 }], [{}, { x: 530, guard: 1 }]]) {
    const { w, me, ally } = arena(o);
    place(ally, 0, 400, spot);
    useFoul(w, me, 'seize');
    assert.deepEqual([me.seizing, me.lock], [null, { kind: 'stiff', left: S.missStiff }], JSON.stringify(spot));
  }
});

test('掴む：見られると悪名。掴んだあとに見つかっても付くが、1回だけ', () => {
  const a = arena({ seen: true });
  place(a.ally, 530, 400);
  step(a.w, G);
  run(a.w, 0.3);
  assert.equal(a.me.infamy, S.infamy);
  const b = arena();
  place(b.ally, 530, 400);
  step(b.w, G);
  assert.equal(b.me.infamy, 0);
  b.w.referee.view = Math.PI / 2;
  run(b.w, 0.3);
  assert.equal(b.me.infamy, S.infamy);
});

test('投げる：見られなければ成功に数える。見られると掴むとは別に悪名が付く', () => {
  for (const seen of [false, true]) {
    const { w, me, ally } = arena({ seen });
    place(ally, 530, 400);
    step(w, G);
    step(w, G);
    assert.ok(me.seizing, '掴んだ直後は投げられない');
    run(w, S.windup);
    const from = ally.x;
    step(w, G);
    assert.equal(me.seizing, null);
    assert.equal(ally.lock.kind, 'fall');
    assert.deepEqual([me.stats.fouls, me.stats.unseenFouls], [1, seen ? 0 : 1], '掴むだけの分は数えない');
    assert.equal(me.infamy, seen ? S.infamy + FOULS.hurl.infamy : 0);
    run(w, FOULS.hurl.time);
    assert.ok(ally.x - from > 100, '遠くへ飛ぶ');
    assert.equal(ally.nextGrudge, me.id, '投げられた味方はうらむ');
  }
});

test('掴む：離さないと振りほどかれて、掴んだ側が硬直する。鬼は早く抜ける', () => {
  const time = (target) => {
    const o = arena();
    place(o[target], 530, 400);
    step(o.w, G);
    let t = 0;
    while (o.me.seizing && t < 5) { step(o.w, idle); t += STEP; }
    assert.ok(o.w.grab || o.me.lock?.kind === 'stiff');
    return t;
  };
  assert.ok(Math.abs(time('ally') - S.hold) < 0.05);
  assert.ok(Math.abs(time('oni') - S.holdOni) < 0.05);
});

test('掴む：掴まれたプレイヤーは、連打すると早く抜けられる', () => {
  const time = (mash) => {
    const { w, me, ally } = arena();
    place(ally, 530, 400, { face: { x: -1, y: 0 } });
    assert.ok(useFoul(w, ally, 'seize'));
    assert.equal(me.lock.kind, 'seized');
    let n = 0;
    while (ally.seizing) step(w, { ...idle, press: mash && ++n % 10 === 0 });
    assert.ok(me.guard > 0, '抜けた直後は掴まれない');
    return w.clock;
  };
  assert.ok(time(true) < time(false) * 0.75);
});

test('鬼が掴んでも捕獲にはならない。投げて倒せば、あがかれずにタッチできる', () => {
  const { w, me, ally } = arena({ mode: 'oni' });
  place(ally, 535, 400);
  step(w, G);
  run(w, 1);
  assert.deepEqual([ally.role, w.grab, heldBy(w, me)], ['runner', null, ally], '触れ続けていても捕まらない');
  step(w, G);
  run(w, FOULS.hurl.stun - 0.1, { x: 1, y: 0, dash: true });
  assert.deepEqual([ally.role, w.grab], ['out', null], 'あがきなしで捕まる');
});

test('鬼を掴む：掴んでいる間は捕まらず、つかまった仲間も助けられる', () => {
  const a = arena();
  place(a.oni, 528, 400);
  useFoul(a.w, a.me, 'seize');
  run(a.w, S.holdOni - 0.1);
  assert.deepEqual([a.w.grab, a.w.phase], [null, 'play']);
  const b = arena();
  place(b.oni, 538, 400);
  place(b.ally, 562, 400);
  step(b.w, idle);
  assert.equal(b.w.grab?.preyId, b.ally.id);
  step(b.w, G);
  assert.equal(b.w.grab, null);
  assert.deepEqual([b.ally.lock, b.ally.role, b.oni.lock.kind], [null, 'runner', 'seized']);
});

test('盾：掴んだ味方を鬼へ向けると、代わりにつかまる。あがく機会は残る。背中を取られたら自分がつかまる', () => {
  const setup = (x, seen = false) => {
    const o = arena({ seen });
    place(o.ally, 530, 400);
    step(o.w, G);
    run(o.w, 0.1);
    place(o.oni, x, 400);
    step(o.w, idle);
    return o;
  };
  const front = setup(552);
  assert.equal(front.w.grab?.preyId, front.ally.id);
  assert.equal(front.me.lock, null);
  assert.ok(front.w.grab.width > 0 && front.ally.role === 'runner');
  assert.equal(front.ally.nextGrudge, front.me.id);
  assert.equal(front.me.stats.fouls, 0, '星の材料にはしない');
  front.w.grab.plan = Infinity;
  run(front.w, STRUGGLE.time + STEP);
  assert.deepEqual([front.ally.role, front.w.phase], ['oni', 'play']);
  const back = setup(474);
  assert.equal(back.w.grab?.preyId, back.me.id);
  assert.equal(setup(552, true).me.infamy, S.infamy + FOULS.shield.infamy);
});

test('掴む：掴んだ側が殴られると手が離れ、相手は自由になる', () => {
  const { w, me, ally, oni } = arena();
  place(ally, 530, 400);
  step(w, G);
  place(oni, 440, 400, { face: { x: 1, y: 0 } });
  oni.loadout.oni = ['punch'];
  assert.ok(useFoul(w, oni, 'punch'));
  assert.equal(me.lock.kind, 'stun');
  step(w, idle);
  assert.deepEqual([me.seizing, ally.lock], [null, null]);
});

test('掴む：どのステージでも、引きずった相手が障害物や枠の外に入らない', () => {
  for (const base of Object.values(STAGES)) {
    for (let k = 0; k < 24; k++) {
      const { w, me, ally } = arena({ base });
      const [x, y] = base.spawns[k % base.spawns.length];
      place(me, x, y);
      place(ally, x + 20, y);
      step(w, G);
      assert.ok(me.seizing);
      const a = (k / 24) * Math.PI * 2;
      for (let i = 0; i < 90; i++) {
        me.seizing && (me.seizing.left = 1);
        step(w, { x: Math.cos(a + i / 40), y: Math.sin(a + i / 40) });
        for (const o of w.stage.obstacles) assert.ok(!(o.tall && inRect(ally, o, -1)), `${base.id} ${o.kind}`);
        assert.ok(inRect(ally, base.bounds, 0));
      }
    }
  }
});

test('AI：両モードで掴み、投げる。行動不能のまま残されるキャラはいない', () => {
  const n = { seize: 0, hurl: 0 };
  for (let seed = 1; seed <= 16; seed++) {
    const w = createWorld({ seed, mode: seed % 2 ? 'run' : 'oni', stage: Object.values(STAGES)[seed % 3] });
    const me = getPlayer(w);
    const brain = createBrain(CHARACTERS[me.id]);
    while (w.phase !== 'over') { // プレイヤーもAIに任せる
      me.brain = brain;
      const input = { ...aiInput(w, me, STEP) };
      me.brain = null;
      step(w, input);
      for (const e of w.events) {
        if (e.type === 'seize') n.seize++;
        if (e.type === 'foul' && e.kind === 'hurl') n.hurl++;
      }
      for (const a of w.actors) if (a.lock?.kind === 'seized' && w.phase === 'play') assert.ok(holderOf(w, a), `${seed}: ${a.id}`);
    }
  }
  assert.ok(n.seize >= 5 && n.hurl >= 3, JSON.stringify(n));
});

// ---- ギミック技 ----

test('ギミック技：追われて隠れ切ると得点。鬼が遠い、途中で出たときは入らない', () => {
  const bush = { kind: 'bush', x: 470, y: 370, w: 60, h: 60 };
  const play = (gap, leave) => {
    const { w, me, oni } = arena({ zones: [bush] });
    place(oni, 500 + gap, 400);
    const got = tricks(run(w, R.hide - 0.5), me);
    if (leave) place(me, 500, 480);
    return [...got, ...tricks(run(w, 1), me)];
  };
  assert.deepEqual(play(120), ['hide']);
  assert.deepEqual(play(R.hideNear + 20), []);
  assert.deepEqual(play(120, true), []);
});

test('ギミック技：実際の滑り台・踏切板・回る遊具・噴水・ジャングルジム・木・観覧席で得点できる', () => {
  // [ステージ, 自分の位置, 高さ, 入力, 鬼の位置, 技]
  const slide = SCHOOLYARD.obstacles.find((o) => o.slick);
  const cases = [
    [SCHOOLYARD, [slide.x + 10, slide.y + 15], 46, { x: 1, y: 0 }, [450, 230], 'chute'],
    [GYM, [410, 306], 0, { x: 1, y: 0, dash: true }, [330, 306], 'spring'],
    [SCHOOLYARD, [130, 266], 0, { x: 0, y: 1 }, [130, 380], 'fling'],
    [PARK, [480, 290], 14, idle, [400, 340], 'fling'],
    [SCHOOLYARD, [496, 299], 48, idle, [496, 240], 'perch'],
    [PARK, [665, 203], 48, idle, [665, 260], 'perch'],
    [GYM, [918, 300], 42, idle, [815, 300], 'perch'],
  ];
  for (const [base, at, z, input, foe, kind] of cases) {
    const { w, me, oni } = arena({ base });
    if (kind === 'fling' && base === PARK) w.clock = 5.5; // 水が上がる直前
    place(me, ...at, { z });
    place(oni, ...foe);
    const got = tricks([...run(w, 0.3, input), ...run(w, 2.6)], me);
    assert.ok(got.includes(kind), `${base.id} ${kind}: ${got}`);
    assert.ok(me.stats.tricks >= TRICKS[kind]);
  }
});

test('ギミック技：殴って・投げて池などに突っ込ませると得点。見られたら入らない', () => {
  const zones = [{ kind: 'pond', x: 590, y: 400, rx: 60, ry: 60 }];
  for (const seen of [false, true]) {
    for (const foul of ['punch', 'seize']) {
      const { w, me, oni } = arena({ zones, seen });
      place(oni, 530, 400);
      w.noTagBack = 0;
      useFoul(w, me, foul);
      const events = run(w, 0.3);
      if (foul === 'seize') useFoul(w, me, 'seize');
      events.push(...run(w, 0.5));
      assert.deepEqual(tricks(events, me), seen ? [] : ['toss'], `${foul} ${seen}`);
      assert.equal(me.stats.tricks, seen ? 0 : TRICKS.toss);
    }
  }
});

test('ギミック技：砂場の砂かけと、滑る床のスライディングを当てると得点。外れ・目撃は入らない', () => {
  const zones = { sandbox: [{ kind: 'sandbox', x: 440, y: 340, w: 90, h: 120 }], wax: [{ kind: 'wax', x: 440, y: 340, w: 90, h: 120 }] };
  for (const [kind, foul] of [['sandbox', 'sand'], ['wax', 'slide']]) {
    for (const [seen, x, want] of [[false, 580, 1], [true, 580, 0], [false, 850, 0]]) {
      const { w, me, oni } = arena({ zones: zones[kind], seen });
      place(oni, x, 400);
      step(w, idle);
      me.face = { x: 1, y: 0 };
      const events = run(w, STEP, { ...idle, foul });
      assert.deepEqual(tricks([...events, ...run(w, 0.9)], me), want ? [kind] : [], `${kind} ${seen} ${x}`);
    }
  }
});

test('ギミック技：鬼は、隠れた相手やギミックで転んだ相手を捕まえると得点。ふつうの捕獲は入らない', () => {
  const bush = { kind: 'bush', x: 500, y: 370, w: 60, h: 60 };
  for (const [zones, more, want] of [[[], {}, 0], [[bush], {}, 1], [[], { snared: 2 }, 1]]) {
    const { w, me, ally } = arena({ mode: 'oni', zones });
    place(ally, 525, 400, more);
    const events = run(w, 0.05);
    if (w.grab) w.grab.plan = Infinity;
    events.push(...run(w, STRUGGLE.time + 0.1));
    assert.equal(ally.role, 'out');
    assert.equal(tricks(events, me).length, want);
  }
});

test('ギミック技：同じ技は間隔が空くまで入らず、1ラウンドの上限で止まる。星とスコアは変わらない', () => {
  const { w, me } = arena();
  award(w, me, 'toss');
  award(w, me, 'toss');
  assert.equal(me.stats.tricks, TRICKS.toss);
  for (const k of Object.keys(TRICKS)) award(w, me, k);
  assert.equal(me.stats.tricks, R.max);
  assert.equal(me.stats.fouls, 0);
  w.timeLeft = 0.01;
  step(w, idle);
  assert.equal(w.result.tricks, R.max, 'ラウンドの結果に残る');
  const round = { outcome: 'escaped', caught: 0, runners: 5, survived: 90, timeLeft: 0, fouls: 0, unseenFouls: 0, penalties: 0, taunts: 0 };
  const [a, b] = [0, R.max].map((n) => evaluate({ mode: 'run', results: [{ ...round, tricks: n }, round, round] }));
  assert.deepEqual([a.stars, a.score, a.tricks, b.tricks], [b.stars, b.score, 0, R.max]);
  assert.equal(payout(b).total - payout(a).total, R.max);
  assert.equal(payout(b).trick, R.max);
});
