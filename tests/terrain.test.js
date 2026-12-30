// 高さ・ギミック・あがき・操作の割り当て
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, getPlayer, step, STEP } from '../src/logic/world.js';
import { FOULS, STRUGGLE, TERRAIN } from '../src/logic/config.js';
import { succeed, useFoul } from '../src/logic/fouls.js';
import { evaluate } from '../src/logic/match.js';
import { canSee } from '../src/logic/referee.js';
import { pathClear, peakOf, sightClear, topAt } from '../src/logic/geometry.js';
import { concealed, surfaceAt } from '../src/logic/terrain.js';
import { SCHOOLYARD } from '../src/logic/stages.js';
import { createInput } from '../src/view/input.js';

const idle = { x: 0, y: 0 };
const east = { x: 1, y: 0 };

// 校庭とは別の配置で、部品がどのステージでも同じように働くことも確かめる
function arena({ obstacles = [], zones = [], seen = false, mode = 'run', playerId = 'pyoko' } = {}) {
  const w = createWorld({ seed: 1, mode, playerId, stage: { ...SCHOOLYARD, id: 'test', obstacles, zones, patrol: [[500, 300], [501, 300]] } });
  w.phase = 'play';
  const me = getPlayer(w);
  const foe = w.actors.find((a) => (mode === 'oni' ? a.role === 'runner' : a.role === 'oni'));
  w.actors.forEach((a, i) => {
    a.x = 60 + i * 40;
    a.y = 90;
    if (a.brain) a.brain.think = Infinity;
  });
  Object.assign(me, { x: 500, y: 400, face: { x: 1, y: 0 } });
  Object.assign(foe, { x: 850, y: 400 });
  w.referee.view = seen ? Math.PI / 2 : -Math.PI / 2;
  return { w, me, foe };
}
const run = (w, sec, input = idle, each) => {
  for (let t = 0; t < sec - 1e-9; t += STEP) {
    step(w, input);
    each?.();
  }
};
const low = (x, y, w, h, top, extra = {}) => ({ kind: 'box', x, y, w, h, tall: false, top, ...extra });
const slope = (x, y, w, h, from, to, extra = {}) => ({ kind: 'ramp', x, y, w, h, tall: false, rise: { axis: 'x', from, to }, ...extra });

test('ジャンプ：スタミナを使って跳び、着地して元の高さに戻る。空中では跳べない', () => {
  const { w, me } = arena();
  step(w, { ...idle, jump: true });
  assert.ok(me.air && me.stamina < 100 - TERRAIN.jumpCost + 1);
  let peak = 0;
  let jumps = 0;
  run(w, 0.4, { ...idle, jump: true }, () => { peak = Math.max(peak, me.z); jumps += w.events.filter((e) => e.type === 'jump').length; });
  assert.equal(jumps, 0);
  assert.ok(peak > 30 && peak < 40, `${peak}`);
  run(w, 0.4);
  assert.deepEqual([me.z, me.air], [0, false]);
});

test('低い障害物：歩くと止まり、ダッシュなら自動で跳び越える。高いものは越えられない', () => {
  const at = (top, input) => {
    const { w, me } = arena({ obstacles: [low(560, 340, 26, 120, top)] });
    run(w, 1, input);
    return me.x;
  };
  assert.ok(Math.abs(at(20, east) - 547) < 1);
  assert.ok(at(20, { ...east, dash: true }) > 600);
  assert.ok(at(44, { ...east, dash: true }) < 548);
});

test('坂と台：低い側から歩いて登れ、横や高い側からは入れない。縁から落ちる', () => {
  const obstacles = [slope(540, 380, 64, 40, 0, 30), low(604, 380, 50, 40, 30)];
  const a = arena({ obstacles });
  run(a.w, 0.9, east);
  assert.equal(a.me.z, 30);
  run(a.w, 0.8, east);
  assert.ok(a.me.x > 660 && a.me.z === 0);
  const b = arena({ obstacles });
  Object.assign(b.me, { x: 590, y: 440 });
  run(b.w, 0.5, { x: 0, y: -1 });
  assert.ok(b.me.y > 432);
});

test('よじ登り：遊具へ進み続けると上に乗る。上にいる相手には、下からタッチできない', () => {
  const { w, me, foe } = arena({ obstacles: [low(540, 360, 100, 80, 48, { climb: true })] });
  run(w, 0.75, east);
  assert.equal(me.z, 48);
  Object.assign(foe, { x: 535 - 9, y: 400 });
  me.x = 545;
  step(w, idle);
  assert.equal(w.grab, null);
  assert.equal(w.phase, 'play');
});

test('滑り台：上に立つと自動で、走るより速く滑り降りる。下からは登れない', () => {
  const obstacles = [slope(520, 385, 92, 30, 48, 0, { slick: true })];
  const { w, me } = arena({ obstacles });
  Object.assign(me, { x: 522, z: 47 });
  step(w, idle);
  assert.equal(me.motion.kind, 'chute');
  const from = me.x;
  run(w, 0.25);
  assert.ok((me.x - from) / 0.25 > 300);
  run(w, 0.5);
  assert.ok(me.x > 640 && me.z === 0 && !me.motion);
  run(w, 1, { x: -1, y: 0, dash: true });
  assert.ok(me.x > 600);
});

test('突き落とし：高い所から殴り落とされると、起き上がりが1秒遅れる。自分で降りれば平気', () => {
  const { w, me, foe } = arena({ obstacles: [low(480, 360, 80, 80, 48)] });
  const ally = w.actors.find((a) => a.role === 'runner' && !a.isPlayer);
  Object.assign(me, { z: 48 });
  Object.assign(ally, { x: 545, y: 400, z: 48 });
  assert.ok(useFoul(w, me, 'punch'));
  let dropped = false;
  run(w, 0.6, idle, () => { dropped ||= w.events.some((e) => e.type === 'drop' && e.id === ally.id); });
  assert.ok(dropped);
  assert.equal(ally.lock.kind, 'fall');
  assert.ok(ally.lock.left > FOULS.punch.stun - 0.6 + TERRAIN.dropStun - 0.05);
  foe.x = 850;
  run(w, 1, east);
  assert.deepEqual([me.z, me.lock], [0, null]);
});

test('水たまり：走り込むと滑って転び、歩けば転ばない。殴り込まれても転ぶ', () => {
  const zones = [{ kind: 'puddle', x: 560, y: 400, rx: 40, ry: 30 }];
  const slipped = (input) => {
    const { w, me } = arena({ zones });
    let hit = false;
    run(w, 1, input, () => { hit ||= w.events.some((e) => e.type === 'slip' && e.id === me.id); });
    return hit;
  };
  assert.equal(slipped(east), false);
  assert.equal(slipped({ ...east, dash: true }), true);
  const { w, me } = arena({ zones });
  const ally = w.actors.find((a) => a.role === 'runner' && !a.isPlayer);
  me.x = 480;
  Object.assign(ally, { x: 515, y: 400 });
  useFoul(w, me, 'punch');
  run(w, 0.3);
  assert.equal(ally.lock.kind, 'fall');
  assert.ok(ally.lock.left > FOULS.punch.stun);
});

test('回る遊具：触れると外へ弾き飛ばされる。殴って突っ込ませると転倒もする', () => {
  const obstacles = [low(540, 372, 56, 56, 44, { round: true, spin: true })];
  const a = arena({ obstacles });
  run(a.w, 0.5, east);
  assert.ok(a.me.x < 520);
  assert.equal(a.me.lock, null);
  const b = arena({ obstacles });
  const ally = b.w.actors.find((o) => o.role === 'runner' && !o.isPlayer);
  b.me.x = 440;
  Object.assign(ally, { x: 480, y: 400 });
  useFoul(b.w, b.me, 'punch');
  run(b.w, 0.5);
  assert.equal(ally.lock.kind, 'fall');
});

test('茂み：中にいるとホー先生に見られず、犯則も目撃されない。茂みは視線もさえぎる', () => {
  const { w, me } = arena({ seen: true, zones: [{ kind: 'bush', x: 470, y: 370, w: 60, h: 60 }] });
  step(w, idle);
  assert.equal(me.zone, 'bush');
  assert.equal(canSee(w, me), false);
  assert.equal(canSee(w, { x: 500, y: 450 }), false);
  assert.equal(sightClear(w.stage, { x: 400, y: 300 }, { x: 440, y: 300 }), true);
  useFoul(w, me, 'punch');
  assert.equal(me.infamy, 0);
  assert.ok(concealed(me));
  run(w, TERRAIN.hideTime);
  assert.equal(concealed(me), false, '長居すると、鬼にはばれる');
});

test('茂み：AIの鬼は隠れた相手を見失って別の相手を追い、長居した相手は追う', () => {
  const { w, me, foe } = arena({ zones: [{ kind: 'bush', x: 470, y: 370, w: 60, h: 60 }] });
  const other = w.actors.find((a) => a.role === 'runner' && !a.isPlayer);
  for (const a of w.actors) if (a.role === 'runner' && a !== me && a !== other) Object.assign(a, { x: 30, y: 80 });
  Object.assign(foe, { x: 640, y: 400 });
  Object.assign(other, { x: 640, y: 180 });
  Object.assign(me, { zone: 'bush', hiding: 0 });
  foe.brain.think = 0;
  step(w, idle);
  assert.equal(foe.brain.targetId, other.id);
  Object.assign(foe, { x: 640, y: 400 });
  Object.assign(foe.brain, { think: 0, targetId: null });
  me.hiding = TERRAIN.hideTime + 1;
  step(w, idle);
  assert.equal(foe.brain.targetId, me.id);
});

test('スライディングは、跳んでいる相手の下をくぐる', () => {
  const { w, me } = arena();
  const ally = w.actors.find((a) => a.role === 'runner' && !a.isPlayer);
  Object.assign(ally, { x: 560, y: 400, z: 22, top: 22, air: true, vz: 200 });
  useFoul(w, me, 'slide');
  run(w, 0.3);
  assert.equal(ally.lock, null);
});

const press = { ...idle, press: true };
// プレイヤーをつかませる
function grabbed(o) {
  const s = arena(o);
  Object.assign(s.foe, { x: 520, y: 400 });
  step(s.w, idle);
  assert.equal(s.w.grab.preyId, s.me.id);
  return s;
}
const until = (w, share) => run(w, share * STRUGGLE.time - w.grab.t - STEP / 2);

test('あがき：当たりの中で押すと振りほどき、鬼は1.2秒動けない。スタミナを使い、しばらくつかまれない', () => {
  const { w, me, foe } = grabbed();
  until(w, w.grab.at);
  step(w, press);
  assert.equal(w.grab, null);
  assert.equal(w.phase, 'play');
  assert.deepEqual(foe.lock, { kind: 'stiff', left: STRUGGLE.oniStiff });
  assert.ok(Math.abs(me.stamina - (100 - FOULS.wriggle.stamina)) < 1e-9);
  assert.deepEqual([me.stats.fouls, me.stats.unseenFouls, me.infamy], [0, 0, 0], '評価には数えない');
  foe.lock = null;
  run(w, 1, idle, () => Object.assign(foe, { x: me.x + 10, y: me.y, lock: null }));
  assert.equal(w.grab, null);
  run(w, 1, idle, () => { if (!w.grab) Object.assign(foe, { x: me.x + 10, y: me.y, lock: null }); });
  assert.ok(w.grab, '時間が過ぎれば、またつかまれる');
  assert.ok(w.grab.width < STRUGGLE.zone * STRUGGLE.repeat + 1e-9, '2回目は当たりが狭い');
});

test('あがき：外す・何もしないと、通常どおり捕獲。つかまれた直後の連打は数えない', () => {
  const a = grabbed();
  step(a.w, press);
  assert.ok(a.w.grab, '猶予のうち');
  until(a.w, STRUGGLE.deaf / STRUGGLE.time + 0.03);
  step(a.w, press);
  assert.equal(a.w.fallen.outcome, 'caught');
  const b = grabbed();
  run(b.w, STRUGGLE.time + STEP);
  assert.equal(b.w.fallen.outcome, 'caught');
});

test('あがき：見られていれば悪名+15。疲れていると当たりが狭い', () => {
  const { w, me } = grabbed({ seen: true });
  const wide = w.grab.width;
  until(w, w.grab.at);
  w.referee.view = Math.PI / 2;
  step(w, press);
  assert.equal(me.infamy, 15);
  assert.deepEqual([me.stats.fouls, me.stats.unseenFouls], [0, 0]);
  const s = arena();
  s.me.stamina = 0;
  Object.assign(s.foe, { x: 520, y: 400 });
  step(s.w, idle);
  assert.ok(s.w.grab.width < wide * 0.6);
});

test('あがき：何度成功しても星とポイントは変わらず、ほかの犯則は数える', () => {
  const play = (wriggle, sand) => {
    const { w, me, foe } = grabbed();
    if (wriggle) {
      until(w, w.grab.at);
      step(w, press);
      assert.equal(me.escapes, 1);
    } else {
      w.grab = null;
      me.lock = foe.lock = null;
    }
    if (sand) succeed(w, { kind: 'sand', by: me.id, hit: false, seen: false, done: true, credited: false }, foe);
    const { fouls, unseenFouls, penalties } = me.stats;
    const round = { outcome: 'escaped', caught: 0, runners: 5, survived: 90, timeLeft: 0, fouls, unseenFouls, penalties };
    const { stars, score, value } = evaluate({ mode: 'run', results: [round, round, round] });
    return { stars, score, value };
  };
  assert.deepEqual(play(true, false), play(false, false));
  assert.deepEqual(play(true, true), play(false, true));
  assert.ok(play(true, true).score > play(true, false).score);
});

test('あがき：AIも同じ仕組みで振りほどく・捕まる。おにモードでも働く', () => {
  for (const mode of ['run', 'oni']) {
    const outcome = (hit) => {
      const { w, me, foe } = arena({ mode });
      const oni = mode === 'oni' ? me : foe;
      const prey = w.actors.find((a) => a.role === 'runner' && !a.isPlayer);
      if (mode === 'run') me.y = 480;
      Object.assign(oni, { x: 520, y: 400 });
      Object.assign(prey, { x: 535, y: 400 });
      step(w, idle);
      w.grab.plan = hit ? w.grab.at : 0.99;
      run(w, STRUGGLE.time + STEP);
      return { prey, w };
    };
    const free = outcome(true);
    assert.deepEqual([free.prey.role, free.prey.escapes, free.prey.stats.fouls], ['runner', 1, 0]);
    assert.equal(outcome(false).prey.role, mode === 'oni' ? 'out' : 'oni');
  }
});

test('あがき：倒れている相手はもがけない。仲間が鬼を殴れば助かる', () => {
  const a = arena();
  Object.assign(a.foe, { x: 520, y: 400 });
  a.me.lock = { kind: 'fall', left: 1 };
  step(a.w, idle);
  assert.equal(a.w.fallen.outcome, 'caught');
  const { w, me, foe } = grabbed();
  const ally = w.actors.find((o) => o.role === 'runner' && !o.isPlayer);
  Object.assign(ally, { x: 560, y: 400, face: { x: -1, y: 0 } });
  assert.ok(useFoul(w, ally, 'punch'));
  assert.equal(foe.lock.kind, 'stun');
  step(w, idle);
  assert.equal(w.grab, null);
  assert.equal(me.lock, null);
  assert.equal(w.phase, 'play');
});

test('校庭：立体とギミックがそろい、滑り台と坂の高い側は台に接している', () => {
  const s = SCHOOLYARD;
  for (const k of ['climb', 'slick', 'spin']) assert.ok(s.obstacles.some((o) => o[k]), k);
  for (const k of ['bush', 'puddle']) assert.ok(s.zones.some((z) => z.kind === k), k);
  for (const o of s.obstacles.filter((q) => q.rise)) {
    const high = o.rise.from > o.rise.to ? o.x - 2 : o.x + o.w + 2;
    assert.equal(surfaceAt(s, high, o.y + o.h / 2).z, peakOf(o), o.kind);
    assert.equal(topAt(o, o.rise.from > o.rise.to ? o.x : o.x + o.w, o.y), peakOf(o));
  }
  // 先生の巡回路は茂みを通らない
  const walk = { obstacles: s.zones.filter((z) => z.kind === 'bush') };
  const pts = s.patrol.map(([x, y]) => ({ x, y }));
  pts.forEach((p, i) => assert.ok(pathClear(walk, p, pts[(i + 1) % pts.length], 12)));
});

// 画面のない環境で入力だけを動かす、最小の代役
function fakeInput() {
  const spot = () => {
    const on = {};
    return { on, style: {}, dataset: {}, addEventListener: (t, f) => (on[t] ??= []).push(f), setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) };
  };
  const [win, doc, view, part, dash] = [spot(), spot(), spot(), spot(), spot()];
  dash.dataset.act = 'dash';
  const old = Object.fromEntries(['addEventListener', 'document', 'matchMedia'].map((k) => [k, globalThis[k]]));
  Object.assign(globalThis, { addEventListener: win.addEventListener, document: doc, matchMedia: () => ({ matches: false }) });
  const input = createInput({ ...spot(), querySelector: () => part, querySelectorAll: () => [dash] }, view);
  input.enable(true);
  const fire = (s, type, e = {}) => s.on[type].forEach((f) => f({ preventDefault() {}, ...e }));
  return {
    input,
    key: (type, code) => fire(win, type, { code }),
    mouse: (type, button) => fire(type === 'mousedown' ? view : win, type, { button, movementX: button }),
    touch: (type) => fire(dash, type, { pointerId: 1 }),
    done: () => Object.assign(globalThis, old),
  };
}

test('操作：Shift は押し続ける間だけダッシュ、Space は押した瞬間に1回だけジャンプ', () => {
  const f = fakeInput();
  const read = () => { const { dash, jump, press: any } = f.input.read(); return [dash, jump, any]; };
  try {
    for (const code of ['ShiftLeft', 'ShiftRight']) {
      f.key('keydown', code);
      assert.deepEqual(read(), [true, false, true]);
      assert.deepEqual(read(), [true, false, false], '押し続けている間');
      f.key('keyup', code);
      assert.deepEqual(read(), [false, false, false], 'すぐ離しても跳ばない');
    }
    f.key('keydown', 'Space');
    assert.deepEqual(read(), [false, true, true], '離すのを待たずに跳ぶ');
    assert.deepEqual(read(), [false, false, false], '押し続けても走らず、跳び直さない');
    f.key('keyup', 'Space');
    assert.deepEqual(read(), [false, false, false]);
    f.key('keydown', 'ShiftLeft');
    f.key('keydown', 'Space');
    assert.deepEqual(read(), [true, true, true], '走りながら跳べる');
  } finally { f.done(); }
});

test('操作：タッチのダッシュボタンは、長押しで走り、ちょん押しで跳ぶ', async () => {
  const f = fakeInput();
  try {
    f.touch('pointerdown');
    const first = f.input.read();
    assert.deepEqual([first.dash, first.jump, first.press], [true, false, true]);
    f.touch('pointerup');
    const tap = f.input.read();
    assert.deepEqual([tap.dash, tap.jump, tap.press], [false, true, false], '離した分は、あがきの操作に数えない');
    f.touch('pointerdown');
    await new Promise((ok) => setTimeout(ok, 260));
    f.touch('pointerup');
    assert.equal(f.input.read().jump, false);
  } finally { f.done(); }
});

test('操作：マウスだけでもキーボードだけでも、同じ犯則とカメラを操作できる', () => {
  const f = fakeInput();
  try {
    for (const [button, code, act] of [[0, 'KeyZ', 'foul0'], [2, 'KeyX', 'foul1'], [1, 'KeyG', 'seize']]) {
      f.mouse('mousedown', button);
      assert.equal(f.input.read().act, act);
      f.key('keydown', code);
      assert.equal(f.input.read().act, act);
    }
    for (const [code, act] of [['KeyQ', 'foul2'], ['KeyE', 'special']]) {
      f.key('keydown', code);
      assert.equal(f.input.read().act, act);
    }
    f.mouse('mousemove', 50);
    assert.ok(f.input.look(0.1).side > 0);
    assert.equal(f.input.look(0.1).side, 0);
    f.key('keydown', 'KeyV');
    assert.ok(f.input.look(0.1).side > 0);
    for (const code of ['KeyJ', 'KeyK', 'KeyL', 'KeyU']) {
      f.key('keydown', code);
      assert.equal(f.input.read().act, null, `${code} は廃止`);
    }
  } finally { f.done(); }
});
