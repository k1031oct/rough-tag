// 校庭以外のステージ：配置の健全さ、固有のギミック、AIの経路探し
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, getPlayer, step, STEP } from '../src/logic/world.js';
import { FOULS, REFEREE, SIDELINE, TERRAIN, TUNE } from '../src/logic/config.js';
import { useFoul } from '../src/logic/fouls.js';
import { canSee } from '../src/logic/referee.js';
import { createMatch, endRound, startRound } from '../src/logic/match.js';
import { bushesOf, dist, inRect, pathClear, peakOf, pondsOf } from '../src/logic/geometry.js';
import { concealed, surfaceAt } from '../src/logic/terrain.js';
import { createRng } from '../src/logic/rng.js';
import { SCHOOLYARD, STAGES, STAGE_IDS } from '../src/logic/stages.js';

const idle = { x: 0, y: 0 };
const east = { x: 1, y: 0 };
const dashEast = { ...east, dash: true };

function arena({ obstacles = [], zones = [], seen = false, mode = 'run', playerId = 'pyoko' } = {}) {
  const w = createWorld({ seed: 1, mode, playerId, stage: { ...SCHOOLYARD, id: 'test', obstacles, zones, patrol: [[500, 300], [501, 300]] } });
  w.phase = 'play';
  const me = getPlayer(w);
  const foe = w.actors.find((a) => a.role === 'oni');
  const ally = w.actors.find((a) => a.role === 'runner' && !a.isPlayer);
  w.actors.forEach((a, i) => {
    a.x = 60 + i * 40;
    a.y = 90;
    if (a.brain) a.brain.think = Infinity;
  });
  Object.assign(me, { x: 500, y: 400, face: { x: 1, y: 0 } });
  Object.assign(foe, { x: 850, y: 400 });
  w.referee.view = seen ? Math.PI / 2 : -Math.PI / 2;
  return { w, me, foe, ally };
}
const run = (w, sec, input = idle, each) => {
  for (let t = 0; t < sec - 1e-9; t += STEP) {
    step(w, input);
    each?.();
  }
};
const low = (x, y, w, h, top, extra = {}) => ({ kind: 'box', x, y, w, h, tall: false, top, ...extra });

/* ---- 配置 ---- */

for (const id of STAGE_IDS) {
  test(`${id}：出現位置・巡回路・結果画面の立ち位置が、障害物や先生の入れない場所に重ならない`, () => {
    const s = STAGES[id];
    assert.equal(s.id, id);
    assert.equal(s.spawns.length, 6);
    assert.deepEqual(s.bounds, SCHOOLYARD.bounds, '表示層は、広さが同じであることを前提にしている');
    const walk = { obstacles: [...s.obstacles, ...bushesOf(s), ...pondsOf(s)] };
    const pts = s.patrol.map(([x, y]) => ({ x, y }));
    pts.forEach((p, i) => assert.ok(pathClear(walk, p, pts[(i + 1) % pts.length], TUNE.radius - 1), `巡回路 ${i}`));
    for (const [x, y] of [...s.spawns, s.show]) {
      assert.ok(inRect({ x, y }, s.bounds, -TUNE.radius));
      assert.ok(pathClear(walk, { x, y }, { x: x + 1, y }, TUNE.radius), `位置 ${x},${y}`);
    }
    for (const z of s.zones) {
      const r = z.rx ? { x: z.x - z.rx, y: z.y - z.ry, w: z.rx * 2, h: z.ry * 2 } : z;
      assert.ok(inRect(r, s.bounds) && inRect({ x: r.x + r.w, y: r.y + r.h }, s.bounds), `${z.kind} が枠の外`);
    }
    // 坂と滑り台の高い側は、台に接している
    for (const o of s.obstacles.filter((q) => q.rise)) {
      const high = o.rise.from > o.rise.to ? o.x - 2 : o.x + o.w + 2;
      assert.equal(surfaceAt(s, high, o.y + o.h / 2).z, peakOf(o), o.kind);
    }
  });
}

test('公園と体育館：固有のギミックがそろい、隠れる・滑らせる・高所の反則要素が各ステージに1つ以上ある', () => {
  const has = (id, k) => STAGES[id].zones.some((z) => z.kind === k) || STAGES[id].obstacles.some((o) => o.kind === k || o[k]);
  for (const k of ['pond', 'bench', 'climb', 'canopy', 'sandbox', 'jet']) assert.ok(has('park', k), k);
  for (const k of ['stage', 'seat', 'vault', 'mat', 'wax', 'spring']) assert.ok(has('gym', k), k);
  for (const k of ['gust', 'vent', 'solar', 'tank']) assert.ok(has('rooftop', k), k);
  for (const k of ['stream', 'float', 'tower', 'spring']) assert.ok(has('pool', k), k);
  for (const id of STAGE_IDS) {
    assert.ok(has(id, 'bush') || has(id, 'canopy'), `${id} 隠れる`);
    assert.ok(['puddle', 'wax', 'pond'].some((k) => has(id, k)), `${id} 滑らせる・落とす`);
    assert.ok(STAGES[id].obstacles.some((o) => !o.tall && peakOf(o) >= TERRAIN.drop), `${id} 高所`);
  }
});

/* ---- 公園のギミック ---- */

test('池：歩くと遅くなり、橋の上なら遅くならない。突き落とすと起き上がりが遅れる', () => {
  const zones = [{ kind: 'pond', x: 600, y: 400, rx: 200, ry: 80 }];
  const far = (o) => { const { w, me } = arena(o); run(w, 0.6, east); return me.x - 500; };
  assert.ok(Math.abs(far({ zones }) / far({}) - TERRAIN.pondSpeed) < 0.03);
  assert.ok(Math.abs(far({ zones, obstacles: [low(480, 380, 300, 40, 8)] }) - far({})) < 4);
  const { w, me, ally } = arena({ zones: [{ kind: 'pond', x: 640, y: 400, rx: 60, ry: 60 }] });
  Object.assign(ally, { x: 550, y: 400 });
  assert.ok(useFoul(w, me, 'punch'));
  let dunk = false;
  run(w, 0.3, idle, () => { dunk ||= w.events.some((e) => e.type === 'dunk' && e.id === ally.id); });
  assert.ok(dunk);
  assert.ok(ally.lock.left > FOULS.punch.stun);
});

test('木登り：葉の中にいる間は先生に見られず、犯則も目撃されない。地面では隠れられない', () => {
  const obstacles = [low(480, 380, 50, 50, 48, { climb: true })];
  const zones = [{ kind: 'canopy', x: 480, y: 380, w: 50, h: 50 }];
  const { w, me } = arena({ obstacles, zones, seen: true });
  Object.assign(me, { x: 440, y: 400 });
  assert.equal(canSee(w, me), true);
  run(w, 0.8, east);
  run(w, 0.3);
  assert.equal(me.z, 48);
  assert.equal(me.zone, 'canopy');
  assert.ok(concealed(me));
  w.referee.view = Math.atan2(me.y - w.referee.y, me.x - w.referee.x);
  assert.equal(canSee(w, me), false);
  assert.equal(canSee(w, { x: me.x, y: me.y }), true, '木そのものは視線をさえぎらない');
  useFoul(w, me, 'punch');
  assert.equal(me.infamy, 0);
  run(w, TERRAIN.hideTime);
  assert.equal(concealed(me), false, '長居すると、鬼にはばれる');
});

test('砂場：足が少し遅くなる代わりに、砂かけが遠くまで届いて長く効く', () => {
  const blind = (zones, d) => {
    const { w, me, foe } = arena({ zones });
    Object.assign(foe, { x: 500 + d, y: 400 });
    step(w, idle);
    useFoul(w, me, 'sand');
    return foe.blind;
  };
  const zones = [{ kind: 'sandbox', x: 440, y: 340, w: 120, h: 120 }];
  assert.equal(blind([], 160), 0);
  assert.equal(blind(zones, 160), FOULS.sand.blind * TERRAIN.sandBlind);
  assert.equal(blind([], 100), FOULS.sand.blind);
});

test('噴水：決まった間隔で上がり、上がっている間だけ視線をさえぎり、上の者を吹き飛ばす', () => {
  const obstacles = [low(470, 360, 60, 60, 14, { round: true, jet: true })];
  const { w, me } = arena({ obstacles, seen: true });
  Object.assign(me, { x: 500, y: 390, z: 14 });
  const behind = { x: 500, y: 460 };
  w.clock = 0;
  step(w, idle);
  assert.deepEqual([w.stage.gushing, me.motion, canSee(w, behind)], [false, null, true]);
  w.clock = TERRAIN.jetPeriod - TERRAIN.jetTime;
  step(w, idle);
  assert.ok(w.events.some((e) => e.type === 'gush'));
  assert.equal(me.motion.kind, 'flung');
  assert.equal(canSee(w, behind), false);
  let peak = 0;
  run(w, 0.8, idle, () => { peak = Math.max(peak, me.z); });
  assert.ok(peak > 45 && dist(me, { x: 500, y: 390 }) > 80);
  run(w, TERRAIN.jetTime);
  assert.equal(w.stage.gushing, false);
  assert.equal(STAGES.park.gushing, undefined, '元の定義は書き換えない');
});

/* ---- 体育館のギミック ---- */

test('観覧席：段を順に上がって最上段へ行ける。最上段へ地面から直接は上がれない', () => {
  const rows = [14, 28, 42].map((top, i) => low(560 + i * 36, 300, 36, 200, top, i === 2 ? { tier: true } : {}));
  const a = arena({ obstacles: rows });
  run(a.w, 1.4, { ...east, vault: true });
  assert.ok(a.me.z === 42 || a.me.x > 668, `z=${a.me.z} x=${a.me.x}`);
  const b = arena({ obstacles: [rows[2]] });
  run(b.w, 1.4, { ...east, vault: true, dash: true });
  assert.equal(b.me.z, 0);
});

test('滑る床：曲がりにくく、スライディングと突き飛ばしが遠くまで伸びる。走っても転ばない', () => {
  const zones = [{ kind: 'wax', x: 300, y: 300, w: 600, h: 200 }];
  const slide = (z) => { const { w, me } = arena({ zones: z }); step(w, idle); useFoul(w, me, 'slide'); run(w, 1.4); return me.x; };
  assert.ok(slide(zones) > slide([]) + 60);
  const shove = (z) => {
    const { w, me, ally } = arena({ zones: z });
    Object.assign(ally, { x: 550, y: 400 });
    step(w, idle);
    useFoul(w, me, 'punch');
    run(w, 1.4);
    return ally.x;
  };
  assert.ok(shove(zones) > shove([]) + 30);
  const { w, me } = arena({ zones });
  run(w, 0.8, dashEast);
  assert.equal(me.lock, null);
  const x = me.x;
  run(w, 0.3, { x: -1, y: 0 });
  assert.ok(me.x > x, '急には引き返せない');
});

test('マット：転んでも半分の時間で起き上がり、突き落とされても痛くない', () => {
  const zones = [{ kind: 'mat', x: 400, y: 300, w: 300, h: 200 }];
  const down = (z) => {
    const { w, me } = arena({ zones: z });
    step(w, idle);
    me.lock = { kind: 'fall', left: 1.5 };
    let t = 0;
    while (me.lock) { step(w, idle); t += STEP; }
    return t;
  };
  assert.ok(Math.abs(down([]) - 1.5) < 0.05 && Math.abs(down(zones) - 0.75) < 0.05);
  const drop = (z) => {
    const { w, me, ally } = arena({ obstacles: [low(480, 360, 80, 80, 48)], zones: z });
    me.z = 48;
    Object.assign(ally, { x: 545, y: 400, z: 48 });
    useFoul(w, me, 'punch');
    let hurt = false;
    run(w, 0.6, idle, () => { hurt ||= w.events.some((e) => e.type === 'drop'); });
    return hurt;
  };
  assert.deepEqual([drop([]), drop(zones)], [true, false]);
});

test('踏切板：走り込むと、タッチの届かない高さで跳び箱を越える。歩いて乗っても跳ばない', () => {
  const o = { obstacles: [low(570, 380, 70, 40, 28)], zones: [{ kind: 'spring', x: 530, y: 380, w: 32, h: 40 }] };
  const a = arena(o);
  let peak = 0;
  run(a.w, 1.3, dashEast, () => { peak = Math.max(peak, a.me.z); });
  assert.ok(peak > 60 && a.me.x > 660, `${peak} ${a.me.x}`);
  const b = arena(o);
  run(b.w, 0.6, east);
  assert.deepEqual([b.me.z, b.me.air], [0, false]);
});

/* ---- 屋上とプールのギミック ---- */

test('流れるプール：立っているだけで流され、流れに乗ると速く、逆らうと遅い。浮き島の上では流されない', () => {
  const zones = [{ kind: 'stream', x: 200, y: 340, w: 700, h: 120, flow: { x: 1, y: 0 } }];
  const go = (input, more = {}) => { const { w, me } = arena({ zones, ...more }); run(w, 1, input); return me.x - 500; };
  assert.ok(Math.abs(go(idle) - TERRAIN.streamFlow) < 5);
  assert.ok(go(east) > TUNE.runnerSpeed * 1.2 && -go({ x: -1, y: 0 }) < TUNE.runnerSpeed * 0.5 && go({ x: -1, y: 0 }) < -20, '逆らっても進める');
  assert.ok(Math.abs(go(idle, { obstacles: [low(480, 380, 200, 40, 8)] })) < 1);
  const { w, me, ally } = arena({ zones: [{ kind: 'stream', x: 590, y: 340, w: 200, h: 120, flow: { x: 0, y: 1 } }] });
  Object.assign(ally, { x: 550, y: 400 });
  assert.ok(useFoul(w, me, 'punch'));
  let dunk = false;
  run(w, 0.3, idle, () => { dunk ||= w.events.some((e) => e.type === 'dunk' && e.id === ally.id); });
  assert.ok(dunk, '突き落とすと、池と同じく起き上がりが遅れる');
});

test('流れるプール：足止め中とつかみ合いの最中は流されない。AIの鬼も入って追える', () => {
  const zones = [{ kind: 'stream', x: 200, y: 340, w: 700, h: 120, flow: { x: 1, y: 0 } }];
  for (const kind of ['penalty', 'held', 'grab', 'seized', 'count']) {
    const { w, me } = arena({ zones });
    step(w, idle);
    const x = me.x;
    me.lock = { kind, left: 0.5 };
    w.referee.view = -Math.PI / 2;
    run(w, 0.3);
    assert.ok(Math.abs(me.x - x) < 0.01, kind);
  }
});

test('突風：決まった間隔で吹き、吹いている間だけ、歩くより速く押される', () => {
  const zones = [{ kind: 'gust', x: 100, y: 340, w: 800, h: 120, flow: { x: 1, y: 0 } }];
  const { w, me } = arena({ zones });
  w.clock = 0;
  run(w, 1);
  assert.deepEqual([w.stage.blowing, me.x], [false, 500]);
  w.clock = TERRAIN.gustPeriod - TERRAIN.gustTime;
  step(w, idle);
  assert.ok(w.events.some((e) => e.type === 'blow'));
  run(w, 0.5, { x: -1, y: 0 });
  assert.ok(me.x > 500, '向かい風には歩いて逆らえない');
  run(w, TERRAIN.gustTime);
  const x = me.x;
  run(w, 0.5);
  assert.deepEqual([w.stage.blowing, me.x], [false, x]);
  assert.equal(STAGES.rooftop.blowing, undefined, '元の定義は書き換えない');
});

test('流れと突風のギミック技：鬼が近いときに乗り、引き離すと点になる。鬼が遠ければ数えない', () => {
  const zones = [{ kind: 'stream', x: 480, y: 340, w: 400, h: 120, flow: { x: 1, y: 0 } }];
  for (const [gap, want] of [[90, 1], [320, 0]]) {
    const { w, me, foe } = arena({ zones });
    Object.assign(foe, { x: 500 - gap, y: 400 });
    let n = 0;
    run(w, 2.3, { x: 1, y: 0 }, () => { n += w.events.filter((e) => e.type === 'trick' && e.id === me.id && e.kind === 'drift').length; });
    assert.equal(n, want, `鬼まで${gap}`);
  }
});

/* ---- AIの経路探し ---- */

// 場の中の、だれでも立てる場所
function spots(s, rng, n) {
  const b = s.bounds;
  const out = [];
  const solid = { obstacles: s.obstacles.filter((o) => o.tall || o.climb || o.spin || o.jet || o.slick) };
  while (out.length < n) {
    const p = { x: b.x + 14 + rng() * (b.w - 28), y: b.y + 14 + rng() * (b.h - 28) };
    if (pathClear(solid, p, { x: p.x + 0.01, y: p.y }, TUNE.radius)) out.push(p);
  }
  return out;
}
const place = (s, a, p) => Object.assign(a, p, { z: surfaceAt(s, p.x, p.y).z, vz: 0, air: false, lock: null, motion: null, guard: 0, vel: { x: 0, y: 0 }, stamina: 100, blind: 0, zone: null, hiding: 0 });

for (const id of STAGE_IDS) {
  test(`${id}：AIの鬼は、どこからでも、動かない相手のところへ着ける`, () => {
    const s = STAGES[id];
    const rng = createRng(77);
    const slow = [];
    for (let k = 0; k < 150; k++) {
      const w = createWorld({ seed: k + 1, stage: s, playerId: 'pyoko' });
      w.phase = 'play';
      const me = getPlayer(w);
      const oni = w.actors.find((a) => a.role === 'oni');
      w.actors = [me, oni];
      Object.assign(oni.brain, { aggression: 0 });
      const [from, to] = spots(s, rng, 2);
      place(s, oni, from);
      place(s, me, to);
      let t = 0;
      while (!w.grab && w.phase === 'play' && t < 14) { step(w, idle); t += STEP; }
      if (!w.grab && w.phase === 'play') slow.push(`${Math.round(from.x)},${Math.round(from.y)} → ${Math.round(to.x)},${Math.round(to.y)}（${Math.round(oni.x)},${Math.round(oni.y)} で停止）`);
    }
    assert.deepEqual(slow, []);
  });

  test(`${id}：ホー先生は、どこからでも巡回に戻って一周し、隠れた相手をマークしても引っかからない`, () => {
    const s = STAGES[id];
    const rng = createRng(5);
    const free = { obstacles: [...s.obstacles, ...bushesOf(s), ...pondsOf(s)] };
    const lap = s.patrol.reduce((n, [x, y], i) => n + Math.hypot(x - s.patrol[(i + 1) % s.patrol.length][0], y - s.patrol[(i + 1) % s.patrol.length][1]), 0) / REFEREE.speed;
    let n = 0;
    while (n < 40) {
      const [p, q] = spots(s, rng, 2);
      if (!pathClear(free, p, { x: p.x + 0.01, y: p.y }, TUNE.radius)) continue;
      n++;
      const w = createWorld({ seed: n, stage: s });
      w.phase = 'play';
      const me = getPlayer(w);
      w.actors = [me, w.actors.find((a) => a.role === 'oni')];
      w.actors[1].lock = { kind: 'penalty', left: Infinity };
      place(s, w.actors[1], { x: 40, y: 85 });
      me.slippery = Infinity;
      place(s, me, q);
      Object.assign(w.referee, p, { markedId: me.id, markLeft: 8 });
      run(w, 8);
      assert.ok(pathClear(free, w.referee, { x: w.referee.x + 0.01, y: w.referee.y }, TUNE.radius - 1), '入れない場所に入った');
      const from = w.referee.waypoint;
      const seen = new Set();
      run(w, lap * 1.1 + 14, idle, () => seen.add(w.referee.waypoint));
      assert.equal(seen.size, s.patrol.length, `${Math.round(p.x)},${Math.round(p.y)} から（${from}）`);
    }
  });

  test(`${id}：AIだけで進めても、壁に向かって走り続けて止まるキャラがいない。鬼は1体、必ず終わる`, () => {
    const stuck = [];
    for (let seed = 1; seed <= 12; seed++) {
      const w = createWorld({ seed, stage: STAGES[id], mode: seed % 2 ? 'run' : 'oni' });
      const me = getPlayer(w);
      const track = new Map(w.actors.map((a) => [a, { x: a.x, y: a.y, t: 0 }]));
      let steps = 0;
      while (w.phase !== 'over') {
        const t = steps / 60;
        step(w, { x: Math.cos(t), y: Math.sin(t * 0.7), dash: true });
        assert.equal(w.actors.filter((a) => a.role === 'oni').length, 1);
        const calm = w.actors.some((a) => a.role === 'oni' && a.lock?.kind === 'penalty'); // 鬼が5秒動けない間は、逃げ場所で待っていてよい
        for (const a of w.actors) {
          assert.ok((a.role === 'out' ? a.y === w.stage.bounds.y - SIDELINE.gap : inRect(a, w.stage.bounds)) && Number.isFinite(a.z) && a.z >= 0 && a.z < 130);
          const k = track.get(a);
          if (a === me || calm || a.role === 'out' || a.lock || !a.moving || Math.hypot(a.x - k.x, a.y - k.y) > 26) Object.assign(k, { x: a.x, y: a.y, t: 0 });
          // 隅に追い詰められた一瞬の足踏みは許す
          else if ((k.t += STEP) > 5) { stuck.push(`seed${seed} ${a.id} ${a.role} ${Math.round(a.x)},${Math.round(a.y)} z${Math.round(a.z)} ${a.brain.state} 鬼まで${Math.round(dist(a, w.actors.find((o) => o.role === 'oni')))}`); k.t = -Infinity; }
        }
        assert.ok(++steps < 60 * 95);
      }
    }
    assert.deepEqual(stuck, []);
  });
}

test('1プレイの3ラウンドは、選んだステージのまま続く', () => {
  const match = createMatch({ mode: 'run', playerId: 'pyoko', stageId: 'gym', rng: createRng(1) });
  for (let i = 0; i < 3; i++) {
    const w = startRound(match);
    assert.equal(w.stage.id, 'gym');
    endRound(match, { grudges: {} });
  }
  assert.equal(startRound(createMatch({ mode: 'run', playerId: 'pyoko' })).stage.id, 'schoolyard');
});
