// ギミック技：ステージの部品をうまく使うと、ポイントの元（stats.tricks）がたまる。星とスコアには数えない。
// 部品の動きは terrain.js のまま変えず、そこで起きたこと（world.events）と状態を見て判定する。
// 点と歯止め（同じ技の間隔、1ラウンドの上限）は config.js の TRICKS と TRICK_RULE
import { TERRAIN, TRICKS, TRICK_RULE as R } from './config.js';
import { dist } from './geometry.js';
import { concealed, covered } from './terrain.js';

const oniOf = (world) => world.actors.find((a) => a.role === 'oni');

// 得点する。間隔が空いていなければ何も起きない。上限に達していれば paid が 0 になる
export function award(world, a, kind) {
  if (a.trickWait[kind] > 0) return;
  a.trickWait[kind] = R.cooldown;
  const paid = Math.min(TRICKS[kind], R.max - a.stats.tricks);
  a.stats.tricks += paid;
  world.events.push({ type: 'trick', id: a.id, kind, paid });
}

// 鬼に追われているか（鬼が動けない間は、追われていることにならない）
const chased = (world, a, range) => {
  const oni = oniOf(world);
  return a.role === 'runner' && !oni.lock && oni.blind <= 0 && dist(a, oni) <= range;
};

// 相手をギミックに突っ込ませた（殴る・投げる）。その反則を見られていたら得点にならない
function snare(world, victim) {
  const { toss } = victim;
  if (!toss) return;
  victim.toss = null;
  if (!toss.foul.seen) award(world, world.actors.find((a) => a.id === toss.by), 'toss');
}

// 捕獲が確定した。鬼がギミックに乗って追いついた、隠れ場所や高い所で捕まえた、ギミックで転んだ相手を捕まえた
export function creditTrickCatch(world, oni, target) {
  if (oni.ride > 0 || target.snared > 0 || covered(target) || target.z > R.high) award(world, oni, 'catch');
}

const RIDES = { chute: 'chute', spring: 'spring', fling: 'fling', drift: 'drift' };
const SNARES = new Set(['slip', 'dunk', 'drop', 'fling', 'spring']);

export function stepTricks(world, dt) {
  for (const e of [...world.events]) {
    const a = e.id && world.actors.find((o) => o.id === e.id);
    if (!a || a.role === 'out') continue;
    const thrown = Boolean(a.toss);
    if (SNARES.has(e.type)) {
      if (e.type !== 'spring') a.snared = R.recent;
      snare(world, a);
    }
    if (RIDES[e.type] && !thrown) {
      a.ride = R.recent;
      if (!a.trial && chased(world, a, R.near)) a.trial = { kind: RIDES[e.type], left: R.clear };
    }
    if (e.type === 'rustle' && chased(world, a, R.hideNear)) a.trial = { kind: 'hide', left: R.hide };
  }
  for (const a of world.actors) {
    for (const k of ['ride', 'snared']) a[k] = Math.max(0, a[k] - dt);
    for (const k in a.trickWait) a.trickWait[k] = Math.max(0, a.trickWait[k] - dt);
    if (a.toss && (a.toss.left -= dt) <= 0) a.toss = null;
    if (a.role !== 'runner') {
      a.trial = null;
      a.perched = 0;
      continue;
    }
    // 高い所：タッチの届かない高さで、すぐ下の鬼をやりすごす
    const oni = oniOf(world);
    const safe = !a.air && !a.lock && a.z - oni.z > TERRAIN.reach && chased(world, a, R.perchNear);
    a.perched = safe ? a.perched + dt : 0;
    if (a.perched >= R.perch) {
      a.perched = 0;
      award(world, a, 'perch');
    }
    const t = a.trial;
    if (!t) continue;
    // つかまれる・倒れる・（隠れている途中で）出てしまうと失敗
    if (a.lock || (t.kind === 'hide' && !concealed(a))) {
      a.trial = null;
      continue;
    }
    if ((t.left -= dt) > 0) continue;
    a.trial = null;
    if (t.kind === 'hide' || dist(a, oni) >= R.gap) award(world, a, t.kind);
  }
}
