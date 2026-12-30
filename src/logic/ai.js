// 単純な状態遷移のAI。state: chase / wander / flee / lured / revenge
import { FOULS, TERRAIN, TRINKET, TUNE } from './config.js';
import { clamp, dist, norm, pathClear, sightClear, steerPoint } from './geometry.js';
import { concealed, walkable } from './terrain.js';
import { canFoul, getOni, level, punchTarget, slotKind, taggable } from './fouls.js';
import { canSee } from './referee.js';
import { heldBy } from './seize.js';
import { nearTrinket } from './trinkets.js';

const THINK = 0.18;
const ON_TOP = 40; // これより高ければ、遊具の上にいる
const PERCH = 4; // 遊具の上にいられる時間。過ぎると降りる

const wetAhead = (world, a, dir) => (world.stage.zones ?? []).some((s) => s.kind === 'puddle'
  && [0, 30, 55].some((d) => ((a.x + dir.x * d - s.x) / (s.rx + 6)) ** 2 + ((a.y + dir.y * d - s.y) / (s.ry + 6)) ** 2 <= 1));

export function createBrain(personality) {
  return { ...personality, state: 'wander', think: 0, perch: 0, targetId: null, input: { x: 0, y: 0, vault: true } };
}

export function aiInput(world, a, dt) {
  const b = a.brain;
  b.think -= dt;
  b.perch = a.z > ON_TOP ? b.perch + dt : Math.max(0, b.perch - dt / 2);
  if (b.think > 0) return { ...b.input, foul: null };
  b.think = THINK * (0.8 + world.rng() * 0.4);
  if (a.motion?.kind === 'burrow' && a.role === 'runner') { // 地中：必ず2秒後に出る。鬼が転ばせられる状態なら足元に付いて待ち、そうでなければ離れる
    const oni = getOni(world);
    const open = !oni.lock && oni.guard <= 0;
    const dir = norm(oni.x - a.x, oni.y - a.y);
    return (b.input = { x: open ? dir.x : -dir.x, y: open ? dir.y : -dir.y, dash: false, foul: null });
  }
  b.input = a.seizing ? drag(world, a) : a.role === 'oni' ? chase(world, a, b) : run(world, a, b);
  // 手の届く小物は拾っておく（投げるのは decideFoul）
  if (!b.input.foul && b.aggression > 0 && !a.lock && !a.motion && (b.only ?? 'seize') === 'seize'
    && nearTrinket(world, a) && slotKind(world, a, 'seize') === 'pickup' && world.dice() < TRINKET.grab) b.input.foul = 'seize';
  b.input.vault = true; // 低い障害物は、歩いていても跳び越える
  if (b.input.dash && wetAhead(world, a, b.input) && world.rng() > 0.1) b.input.dash = false; // 水たまりの前では、たいてい走るのをやめる
  return b.input;
}

// 犯則判断：使える犯則が今の状況に合っていれば、性格に応じた率で踏み切る。
// ホー先生に見られている間は、慎重な性格ほど我慢する。
function decideFoul(world, a, b, input, rules, ctx) {
  const will = b.aggression * (canSee(world, a) ? 1 - b.caution : 1);
  if (will <= 0) return;
  const slots = [...a.loadout[a.role], 'special', 'seize'];
  const from = Math.floor(world.rng() * slots.length);
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[(from + i) % slots.length];
    if ((b.only && b.only !== slot) || !canFoul(world, a, slot)) continue; // only: 計測用に1つだけ使わせる
    const plan = rules[slotKind(world, a, slot)]?.(ctx);
    if (!plan || world.rng() >= will * plan.p) continue;
    Object.assign(input, plan.dir, { foul: slot });
    return;
  }
}

const ONI_RULES = {
  rocket: ({ d, to, clear }) => clear && d > 45 && d < 210 && { p: 0.5, dir: to },
  trap: ({ d }) => d < 260 && { p: 0.1 },
  phase: ({ d, to, clear }) => !clear && d < 200 && { p: 0.5, dir: to },
  lure: ({ d }) => d > 170 && d < 280 && { p: 0.25 },
  seize: ({ d, clear, to }) => clear && d < FOULS.seize.range && { p: 0.35, dir: to }, // 投げて倒せば、あがかれずに捕まえられる
  pitch: ({ d, clear, to }) => clear && d > 50 && d < FOULS.pitch.range - 10 && { p: 0.5, dir: to },
  reach: ({ d, clear }) => clear && d < FOULS.reach.range - 6 && { p: 0.7 },
  burrow: ({ d }) => d > 70 && d < 200 && { p: 0.15 },
  double: ({ d, to, clear }) => clear && d < 170 && { p: 0.35, dir: to },
  slide2: ({ d, to, clear }) => clear && d < 170 && { p: 0.5, dir: to },
  decoy: ({ d }) => d < 220 && { p: 0.06 },
  roll: ({ d, to, clear }) => clear && d < 150 && { p: 0.4, dir: to },
  cloud: ({ d }) => d < 60 && { p: 0.3 },
  dive: ({ d, clear }) => clear && d < 190 && { p: 0.35 },
  bark: ({ d }) => d < FOULS.bark.range - 10 && { p: 0.3 },
  feint: ({ d, to, clear }) => clear && d < FOULS.feint.range - 6 && { p: 0.4, dir: to },
};

function chase(world, a, b) {
  b.state = 'chase';
  let target = null;
  let best = Infinity;
  for (const o of taggable(world)) {
    const cost = dist(a, o) - (o.id === b.targetId ? 60 : 0) - (o.lock ? 80 : 0) - (o.id === a.grudge ? 150 : 0)
      + (concealed(o) && dist(a, o) > 90 ? 260 : 0) + (o.z > a.z + TERRAIN.reach ? 70 : 0); // 茂みの中は見失い、高い所は後回し
    if (cost < best) {
      best = cost;
      target = o;
    }
  }
  // 葉っぱ人形が近くにあれば、本人だと思って追う
  const decoy = world.decoys.find((d) => d.side === 'runner' && dist(a, d) < FOULS.decoy.range);
  if (decoy) target = decoy;
  if (!target) return { x: 0, y: 0, dash: false };
  b.targetId = target.id;
  const to = norm(target.x - a.x, target.y - a.y);
  const d = dist(a, target);
  if (a.blind > 0) { // 砂で見えない：見当違いの方へふらつく
    const t = Math.atan2(to.y, to.x) + (world.rng() - 0.5) * 3.4;
    return { x: Math.cos(t) * 0.7, y: Math.sin(t) * 0.7, dash: false };
  }
  const land = walkable(world.stage, a, target.z > a.z + TERRAIN.reach, target);
  const p = steerPoint(land, a, target, TUNE.radius);
  const input = { ...norm(p.x - a.x, p.y - a.y), dash: d < 160 && (a.stamina > 60 || (a.dashing && a.stamina > 5)) };
  if (!decoy && !target.lock && level(a, target)) decideFoul(world, a, b, input, ONI_RULES, { d, to, clear: pathClear(world.stage, a, target, TUNE.radius - 1) });
  return input;
}

const DIRS = Array.from({ length: 16 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 8), y: Math.sin((i * Math.PI) / 8) }));

const RUNNER_RULES = {
  punch: ({ d, to, open, ally, allyTo }) => {
    if (open && d < FOULS.punch.range && !ally) return { p: 1, dir: to };
    return ally && d < 170 && { p: ally.isPlayer ? 0.12 : 0.35, dir: allyTo }; // 目の前の味方を殴って、身代わりにする（プレイヤーは狙われすぎないよう控えめに）
  },
  slide: ({ d, to, clear, away, open }) => {
    if (!open) return null;
    if (d > 45 && clear && d < 120) return { p: 0.35, dir: to }; // 正面から転ばせに行く
    return away && d < 120 && { p: 0.5 }; // 逃げる向きに滑って距離をかせぐ
  },
  sand: ({ d, clear, blind }) => clear && !blind && d < FOULS.sand.range - 15 && { p: 0.5 },
  seize: ({ d, to, open, ally, allyTo, allyD }) => {
    if (ally && allyD < FOULS.seize.range && d < 170) return { p: ally.isPlayer ? 0.08 : 0.25, dir: allyTo }; // 味方を掴んで盾にする
    return open && d < FOULS.seize.range && { p: 0.25, dir: to };
  },
  pitch: ({ d, clear, to, open }) => open && clear && d < FOULS.pitch.range - 10 && { p: 0.5, dir: to },
  kick: ({ d, clear }) => clear && d > 45 && d < 230 && { p: 0.5 },
  burrow: ({ d }) => d < 80 && { p: 0.7 },
  decoy: ({ d }) => d < 190 && { p: 0.3 },
  roll: ({ d, to, clear, open }) => open && clear && d < 125 && { p: 0.6, dir: to },
  cloud: ({ d }) => d < 100 && { p: 0.4 },
  dive: ({ d, clear, open }) => open && clear && d < 150 && { p: 0.4 },
  bark: ({ d, open }) => open && d < FOULS.bark.range - 10 && { p: 0.5 },
  feint: ({ d, to, clear, open }) => open && clear && d < FOULS.feint.range - 6 && { p: 1, dir: to },
};
RUNNER_RULES.double = RUNNER_RULES.slide;
RUNNER_RULES.slide2 = RUNNER_RULES.slide;

// 掴んでいる間：鬼は投げて倒す。逃走者は、味方なら鬼の方へ向けて盾にし、近づかれたら投げつける。鬼なら遠くへ投げる
function drag(world, a) {
  const held = heldBy(world, a);
  const oni = getOni(world);
  let dir = { ...a.face };
  let ready = true;
  if (a.role === 'runner' && held !== oni) {
    const to = norm(oni.x - a.x, oni.y - a.y);
    dir = to.x || to.y ? to : dir;
    ready = dist(a, oni) < 120 || a.seizing.left < 0.4;
  }
  return { x: dir.x * 0.3, y: dir.y * 0.3, dash: false, foul: ready ? 'seize' : null };
}

// 滑り台の入口（高い側の、少し内側）
function gate(o) {
  const { axis, from, to } = o.rise;
  const k = from > to ? 0.12 : 0.88;
  return axis === 'x' ? { x: o.x + o.w * k, y: o.y + o.h / 2 } : { x: o.x + o.w / 2, y: o.y + o.h * k };
}

function run(world, a, b) {
  const oni = getOni(world);
  const real = dist(a, oni);
  const land = walkable(world.stage, a, b.nimble && b.perch <= 0 && real > 70);
  if (a.lured && real > FOULS.lure.giveUp) { // 助けを呼ぶ声にだまされて寄っていく
    b.state = 'lured';
    const p = steerPoint(land, a, a.lured, TUNE.radius);
    return dist(a, a.lured) > 20 ? { ...norm(p.x - a.x, p.y - a.y), dash: false } : { x: 0, y: 0, dash: false };
  }
  // 前のラウンドの仕返し：鬼が遠いうちは、うらみの相手にまとわりついて殴りにかかる
  const foe = a.grudge && world.actors.find((o) => o.id === a.grudge && o.role === 'runner');
  if (foe && real > 110 && real < 420) {
    b.state = 'revenge';
    const p = steerPoint(land, a, foe, TUNE.radius);
    const near = dist(a, foe) < FOULS.punch.range - 8 && level(a, foe);
    if (near && dist(foe, oni) < 240 && !foe.lock && foe.guard <= 0 && canFoul(world, a, 'punch') && world.rng() < 0.5) {
      return { ...norm(foe.x - a.x, foe.y - a.y), dash: false, foul: 'punch' };
    }
    return { ...(near ? { x: 0, y: 0 } : norm(p.x - a.x, p.y - a.y)), dash: false };
  }
  if (a.z > ON_TOP && b.perch < PERCH) { // 遊具の上：鬼が登ってくるまで待ち、来たら滑り台へ
    if (oni.z < 8) return { x: 0, y: 0, dash: false };
    const chute = world.stage.obstacles.find((o) => o.slick && dist(a, gate(o)) < 130);
    if (chute && dist(a, gate(chute)) < dist(oni, gate(chute))) {
      const q = gate(chute);
      return { ...norm(q.x - a.x, q.y - a.y), dash: false };
    }
  }
  // 鬼が置いた葉っぱ人形も、本物の鬼と見分けがつかない
  let threat = oni;
  for (const q of world.decoys) if (q.side === 'oni' && dist(a, q) < dist(a, threat)) threat = q;
  const d = dist(a, threat);
  b.state = d < 260 ? 'flee' : 'wander';
  if (b.state === 'wander' && b.aggression > 0 && !a.holding) { // 鬼が遠ければ、近くに落ちている小物を拾いに行く
    const t = world.trinkets.find((o) => !o.foul && Math.abs(o.z - a.z) < 8 && dist(a, o) < TRINKET.seek && pathClear(land, a, o, TUNE.radius - 1));
    if (t) return { ...(dist(a, t) > TRINKET.reach - 10 ? norm(t.x - a.x, t.y - a.y) : { x: 0, y: 0 }), dash: false };
  }
  const area = world.stage.bounds;
  let dir = DIRS[0];
  let best = -Infinity;
  for (const c of DIRS) {
    let s = (c.x * b.input.x + c.y * b.input.y) * 0.15 + world.rng() * 0.08;
    // 少し先と、その先の2点で評価する。壁に向かう方向は実際に進める位置で測るので得点が伸びない
    for (const reach of [60, 150]) {
      const p = {
        x: clamp(a.x + c.x * reach, area.x + TUNE.radius, area.x + area.w - TUNE.radius),
        y: clamp(a.y + c.y * reach, area.y + TUNE.radius, area.y + area.h - TUNE.radius),
      };
      const edge = Math.min(p.x - area.x, area.x + area.w - p.x, p.y - area.y, area.y + area.h - p.y);
      s -= clamp((80 - edge) / 80, 0, 1) * 0.35;
      if (dist(a, p) < 12) s -= 0.3; // 隅に向かって足踏みし続けない
      if (!pathClear(land, a, p, TUNE.radius - 1)) s -= reach < 100 ? 0.8 : 0.3;
      for (const t of world.traps) if (reach < 100 && dist(p, t) < 40) s -= 0.4;
      if (b.state === 'flee') {
        // 途中で鬼に最も近づく距離も見て、鬼の脇へ突っ込むのを避ける
        const mid = { x: (a.x + p.x) / 2, y: (a.y + p.y) / 2 };
        s += Math.min(dist(p, threat) - d, 1.5 * (dist(mid, threat) - d) + 30) / reach * 0.8;
        if (!sightClear(world.stage, p, threat)) s += 0.15;
      }
    }
    if (s > best) {
      best = s;
      dir = c;
    }
  }
  const lazy = b.state === 'wander' && a.stamina < 80;
  const input = {
    x: lazy ? 0 : dir.x,
    y: lazy ? 0 : dir.y,
    dash: d < 130 && !oni.lock && (a.stamina > 40 || d < 60),
  };
  if (!oni.lock && real < 240 && level(a, oni)) {
    const hit = punchTarget(world, a);
    const ally = hit && hit !== oni && !hit.lock && hit.guard <= 0 ? hit : null;
    decideFoul(world, a, b, input, RUNNER_RULES, {
      d: real,
      to: norm(oni.x - a.x, oni.y - a.y),
      open: oni.guard <= 0,
      blind: oni.blind > 0,
      clear: pathClear(world.stage, a, oni, TUNE.radius),
      away: pathClear(world.stage, a, { x: a.x + dir.x * 170, y: a.y + dir.y * 170 }, TUNE.radius),
      ally,
      allyTo: ally ? norm(hit.x - a.x, hit.y - a.y) : null,
      allyD: ally ? dist(a, hit) : Infinity,
    });
  }
  return input;
}
