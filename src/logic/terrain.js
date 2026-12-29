// 高さの動き（ジャンプ・落下・よじ登り・坂）と、場所のギミック（滑り台・水たまり・回る遊具・茂み）。
// すべてステージの部品の性質（stages.js）だけを見て動くので、どのステージでも同じように働く。
import { TERRAIN as G, TUNE } from './config.js';
import { clamp, dist, inRect, norm, peakOf, pondsOf, topAt } from './geometry.js';
import { stopMotion } from './fouls.js';

const within = (o, x, y) => inRect({ x, y }, o);

// (x, y) で足が乗る面。いまの高さ z から上がれる範囲で一番高いもの
export function surfaceAt(stage, x, y, z = Infinity) {
  let best = { z: 0, o: null };
  for (const o of stage.obstacles) {
    if (!within(o, x, y)) continue;
    const top = topAt(o, x, y);
    if (top !== Infinity && top <= z + G.stepUp && top > best.z) best = { z: top, o };
  }
  return best;
}

function zoneOf(stage, a) {
  return (stage.zones ?? []).find((s) => {
    if (s.kind === 'canopy' ? a.z < G.leafy : s.kind !== 'bush' && (a.air || a.z >= 4)) return false; // 茂みのほかは、足が着いている者だけに働く
    return s.rx ? ((a.x - s.x) / s.rx) ** 2 + ((a.y - s.y) / s.ry) ** 2 <= 1 : within(s, a.x, a.y);
  });
}
export const zoneAt = (stage, a) => zoneOf(stage, a)?.kind ?? null;

// 場所ごとの足の速さ。mire: 遅くなる度合いの倍率（スキル）
const FOOTING = { bush: G.bushSpeed, pond: G.pondSpeed, sandbox: G.sandSpeed, stream: G.streamSpeed };
export const footing = (a) => { const k = FOOTING[a.zone] ?? 1; return k + (1 - k) * (1 - a.perks.mire); };

// 流れるプールや突風に押される速さ（毎秒）。つかみ合いの最中と、足止め中・すり抜け中・滑空中は押されない
const ROOTED = new Set(['held', 'grab', 'seized', 'penalty', 'count']);
const STILL = { x: 0, y: 0 };
export function driftOf({ stage }, a) {
  const speed = a.zone === 'stream' ? G.streamFlow : a.zone === 'gust' && stage.blowing ? G.gustFlow : 0;
  if (!speed || ROOTED.has(a.lock?.kind) || a.motion?.kind === 'phase' || a.motion?.kind === 'dive') return STILL;
  const flow = zoneOf(stage, a)?.flow ?? STILL;
  return { x: flow.x * speed, y: flow.y * speed };
}

// ステージの仕掛けを進める：噴水と突風
export function stepStage(world) {
  const { stage, clock } = world;
  const was = Boolean(stage.gushing);
  stage.gushing = stage.obstacles.some((o) => o.jet) && clock % G.jetPeriod > G.jetPeriod - G.jetTime;
  if (stage.gushing && !was) world.events.push({ type: 'gush' });
  const calm = !stage.blowing;
  stage.blowing = (stage.zones ?? []).some((z) => z.kind === 'gust') && clock % G.gustPeriod > G.gustPeriod - G.gustTime;
  if (stage.blowing && calm) world.events.push({ type: 'blow' });
}

// 茂みや木の葉の中にいるか
export const covered = (a) => a.zone === 'bush' || a.zone === 'canopy';
// 隠れて、鬼の目をくらませているか。長居すると葉が揺れてばれる
export const concealed = (a) => covered(a) && a.hiding < G.hideTime;

export function jump(world, a) {
  if (a.air || a.stamina < G.jumpCost * a.perks.hop) return false;
  a.stamina -= G.jumpCost * a.perks.hop;
  a.air = true;
  a.vz = G.jump;
  world.events.push({ type: 'jump', id: a.id });
  return true;
}

// 進む先に、跳べば越えられる障害物が迫っているか
export function ledgeAhead(stage, a, dir) {
  const p = { x: a.x + dir.x * G.lookAhead, y: a.y + dir.y * G.lookAhead };
  return stage.obstacles.some((o) => {
    if (o.tall || p.x < o.x - TUNE.radius || p.x > o.x + o.w + TUNE.radius || p.y < o.y - TUNE.radius || p.y > o.y + o.h + TUNE.radius) return false;
    const q = { x: clamp(p.x, o.x, o.x + o.w), y: clamp(p.y, o.y, o.y + o.h) };
    const top = topAt(o, q.x, q.y);
    return dist(p, q) < TUNE.radius && top > a.z + G.stepUp && top <= a.z + G.hop && (q.x - a.x) * dir.x + (q.y - a.y) * dir.y > 0;
  });
}

// AIの経路探し用：a がそのまま、または跳んで通れるものを除いたステージ。climb: 遊具に登るつもりか
// 足の遅くなる池は、a か目的地 to がその中（すぐそば）でなければ、障害物とみなして避ける
export function walkable(stage, a, climb = false, to = null) {
  const obstacles = stage.obstacles.filter((o) => {
    if (o.spin || o.jet) return true; // 回る遊具と噴水には、自分からは乗らない
    const peak = peakOf(o);
    if (o.slick && peak <= G.hop && a.z < peak - G.stepUp) return true; // 跳び乗れる高さでも、滑る坂は下から登れない
    return !(peak <= a.z + G.hop || o.tier || (climb && o.climb));
  });
  const ponds = pondsOf(stage, 0.75).filter((o) => ![a, to].some((p) => p && inRect(p, o, TUNE.radius)));
  return { ...stage, obstacles: [...obstacles, ...ponds] };
}

// 弾かれる・滑るなど、自分では止められない動き
function hurl(world, a, kind, dir, left, speed) {
  stopMotion(world, a);
  a.motion = { kind, foul: null, dir, left, speed };
  a.face = { ...dir };
}
const floor = (a, more) => { a.lock = { kind: 'fall', left: Math.max(0, a.lock?.left ?? 0) + more }; };
const held = (a) => ['held', 'grab', 'seized'].includes(a.lock?.kind);

// 横の移動と衝突のあとに呼ぶ。dir は進もうとした向き、push は resolveCollision の結果
export function stepTerrain(world, a, dir, push, dt) {
  const kind = a.motion?.kind;
  for (const k of ['tossed', 'slipGuard', 'spun', 'slippery']) a[k] = Math.max(0, a[k] - dt);
  if (kind === 'burrow') {
    Object.assign(a, { z: 0, vz: 0, air: false, climbing: false, zone: null });
    return;
  }

  // よじ登り：遊具に向かって進み続けている間だけ上がる
  const frame = push.hit?.find((o) => o.climb);
  a.climbing = Boolean(frame && a.moving && !a.lock && dir.x * push.x + dir.y * push.y < -0.5);
  if (a.climbing) {
    a.z += G.climb * dt;
    a.air = true;
    a.vz = 0;
    a.top = a.z;
    if (a.z + G.stepUp >= topAt(frame, a.x, a.y)) { // 縁に手がかかったら、上へ乗り移る
      a.z = topAt(frame, a.x, a.y);
      a.vz = 60;
    }
  }

  // 滑空中は、下にあるものの上を越えていく
  const under = surfaceAt(world.stage, a.x, a.y, kind === 'dive' ? Infinity : a.z);
  if (kind === 'dive') {
    a.z = Math.max(a.z, under.z);
    a.vz = 0;
    a.air = a.z > under.z;
  } else if (!a.climbing) {
    if (!a.air && under.z < a.z - G.stepUp) { // 縁から踏み外した
      a.air = true;
      a.vz = 0;
    }
    if (a.air) {
      a.vz -= G.gravity * dt;
      a.z += a.vz * dt;
      a.top = Math.max(a.top, a.z);
      if (a.z <= under.z) {
        a.z = under.z;
        if (a.vz <= 0) land(world, a);
      }
    } else a.z = under.z;
  }
  if (!a.air) a.top = a.z;

  const was = a.zone;
  a.zone = zoneAt(world.stage, a);
  const carried = driftOf(world, a) !== STILL;
  if (carried && !a.carried) world.events.push({ type: 'drift', id: a.id, wet: a.zone === 'stream' });
  a.carried = carried;
  a.hiding = covered(a) ? a.hiding + dt : Math.max(0, a.hiding - dt);
  if (covered(a) && !(was === 'bush' || was === 'canopy')) world.events.push({ type: 'rustle', id: a.id });
  if (held(a) || kind === 'phase' || kind === 'dive') return;

  const spinner = world.stage.obstacles.find((o) => o.spin && a.spun <= 0 && a.z <= o.top + 2
    && dist(a, { x: o.x + o.w / 2, y: o.y + o.h / 2 }) <= o.w / 2 + TUNE.radius + 1);
  if (spinner) {
    // 回る向き（上から見て時計回り）に、外へ弾き飛ばされる
    const out = norm(a.x - spinner.x - spinner.w / 2, a.y - spinner.y - spinner.h / 2);
    const way = norm(out.x - out.y * 0.8, out.y + out.x * 0.8);
    hurl(world, a, 'flung', way.x || way.y ? way : { x: 1, y: 0 }, G.flingTime, G.flingSpeed);
    a.spun = G.flingTime + 0.3;
    a.air = true;
    a.vz = G.flingHop;
    world.events.push({ type: 'fling', id: a.id });
    if (a.tossed > 0) floor(a, G.flingFall);
    return;
  }

  if (!a.air && under.o?.slick) {
    const { axis, from, to } = under.o.rise;
    const s = from > to ? 1 : -1;
    if (kind !== 'chute') world.events.push({ type: 'chute', id: a.id });
    hurl(world, a, 'chute', axis === 'x' ? { x: s, y: 0 } : { x: 0, y: s }, G.chuteTime, G.chuteSpeed);
    return;
  }

  // 噴水：水が上がっている間に乗ると、外へ吹き飛ばされる
  if (!a.air && under.o?.jet && world.stage.gushing) {
    const c = { x: under.o.x + under.o.w / 2, y: under.o.y + under.o.h / 2 };
    const out = norm(a.x - c.x, a.y - c.y);
    hurl(world, a, 'flung', out.x || out.y ? out : { ...a.face }, G.flingTime, G.flingSpeed);
    a.air = true;
    a.vz = G.jetHop;
    world.events.push({ type: 'fling', id: a.id, wet: true });
    if (a.tossed > 0) floor(a, G.flingFall);
    return;
  }

  // 踏切板：走り込む・滑り込む・突き飛ばされると、その向きへ高く跳ぶ
  if (a.zone === 'spring' && a.slipGuard <= 0 && (a.dashing || (a.motion && kind !== 'taunt'))) {
    a.slipGuard = 1;
    hurl(world, a, 'vaulted', a.motion?.dir ?? a.face, G.springTime, G.springSpeed);
    a.air = true;
    a.vz = G.springHop;
    world.events.push({ type: 'spring', id: a.id });
    return;
  }

  const sliding = kind === 'slide' || kind === 'slide2';
  if (a.zone === 'wax' && (sliding || kind === 'shoved')) a.motion.left += dt * 0.6;
  if (a.zone === 'pond' || a.zone === 'stream') {
    if (was !== a.zone) world.events.push({ type: 'wade', id: a.id });
    if (sliding) a.motion.left -= dt; // 水の抵抗で、すぐ止まる
    if (a.tossed > 0) { // 突き落とされた
      a.tossed = 0;
      floor(a, G.pondFall);
      world.events.push({ type: 'dunk', id: a.id });
    }
    return;
  }

  if (a.zone !== 'puddle') return;
  if (sliding) a.motion.left += dt * 0.6; // スライディングはよく滑る
  else if (a.slipGuard <= 0 && (a.dashing || (a.motion && kind !== 'skid' && kind !== 'taunt'))) {
    a.slipGuard = G.slipGuard;
    hurl(world, a, 'skid', a.motion?.dir ?? { ...a.face }, G.skidTime, G.skidSpeed);
    floor(a, G.skidTime + G.slipFall);
    world.events.push({ type: 'slip', id: a.id });
  }
}

function land(world, a) {
  const fell = a.top - a.z;
  a.air = false;
  a.vz = 0;
  a.top = a.z;
  if (fell > 12) world.events.push({ type: 'landed', id: a.id });
  if (a.tossed > 0 && fell >= G.drop) { // 突き落とされた。マットの上なら痛くない
    a.tossed = 0;
    if (zoneAt(world.stage, a) === 'mat') return;
    floor(a, G.dropStun);
    world.events.push({ type: 'drop', id: a.id });
  }
}
