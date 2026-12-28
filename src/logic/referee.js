// ホー先生（巡回・視界・目撃）と悪名メーター・ペナルティ。
import { FOULS, REFEREE as R, SPEC, TUNE } from './config.js';
import { angleDiff, clamp, dist, norm, bushesOf, resolveCollision, sightClear, steerPoint } from './geometry.js';

export function createReferee(stage) {
  const [x, y] = stage.patrol[0];
  return { x, y, waypoint: 1, heading: Math.PI / 2, view: Math.PI / 2, markedId: null, markLeft: 0, clock: 0 };
}

// flying: 飛んでいるキャラは背の高い障害物ごしにも見える
export function canSee(world, p, flying = false) {
  const h = world.referee;
  const d = dist(h, p);
  if (d > R.viewRange) return false;
  if (d > 1 && Math.abs(angleDiff(Math.atan2(p.y - h.y, p.x - h.x), h.view)) > R.viewHalfAngle) return false;
  return flying || sightClear(world.stage, h, p);
}

export function stepReferee(world, dt) {
  const h = world.referee;
  h.clock += dt;
  if (h.markedId) {
    h.markLeft -= dt;
    if (h.markLeft <= 0) clearMark(world);
  }
  const marked = world.actors.find((a) => a.id === h.markedId);
  let goal;
  let speed;
  if (marked) {
    goal = marked;
    speed = dist(h, marked) > R.keepDistance || !sightClear(world.stage, h, marked) ? R.markSpeed : 0;
  } else {
    const [x, y] = world.stage.patrol[h.waypoint];
    goal = { x, y };
    speed = R.speed;
    if (dist(h, goal) < 8) h.waypoint = (h.waypoint + 1) % world.stage.patrol.length;
  }
  // 先生は茂みに入らない（外から待つ）
  const walk = { ...world.stage, obstacles: [...world.stage.obstacles, ...bushesOf(world.stage)] };
  const next = steerPoint(walk, h, goal, TUNE.radius);
  const dir = norm(next.x - h.x, next.y - h.y);
  h.x += dir.x * speed * dt;
  h.y += dir.y * speed * dt;
  resolveCollision(walk, h, TUNE.radius);
  if (speed && (dir.x || dir.y)) h.heading = Math.atan2(dir.y, dir.x);

  // 葉っぱ人形が見えているあいだは、マーク中でもそちらに気を取られる
  const decoy = world.decoys.find((d) => dist(h, d) < R.viewRange && sightClear(world.stage, h, d));
  const want = decoy ? Math.atan2(decoy.y - h.y, decoy.x - h.x) : marked
    ? Math.atan2(marked.y - h.y, marked.x - h.x)
    : scanCenter(world) + Math.sin(h.clock * R.scanFreq) * R.scanSwing;
  h.view += clamp(angleDiff(want, h.view), -R.turnRate * dt, R.turnRate * dt);
}

// 普段は進行方向、鬼が見通せる距離にいれば鬼の方向を中心に、一定のリズムで首を振る。
// 視線が行って戻るので、プレイヤーは視界が外れる瞬間を狙える。
function scanCenter(world) {
  const h = world.referee;
  const oni = world.actors.find((a) => a.role === 'oni');
  const inView = dist(h, oni) < R.viewRange && sightClear(world.stage, h, oni);
  return inView ? Math.atan2(oni.y - h.y, oni.x - h.x) : h.heading;
}

function clearMark(world) {
  world.referee.markedId = null;
  world.referee.markLeft = 0;
}

export function stepInfamy(actor, dt) {
  if (actor.infamyHold > 0) actor.infamyHold -= dt;
  else actor.infamy = Math.max(0, actor.infamy - SPEC.infamyDecay * dt);
}

// 実行中の犯則が視界内なら目撃扱いにする。1回の犯則につき目撃は1度だけ。
export function witness(world, actor, foul) {
  if (foul.seen || !canSee(world, actor, foul.kind === 'dive')) return;
  foul.seen = true;
  addInfamy(world, actor, FOULS[foul.kind].infamy, true);
}

export function addInfamy(world, actor, amount, seen) {
  actor.infamy = Math.min(SPEC.infamyMax, actor.infamy + amount);
  actor.infamyHold = SPEC.infamyDecayDelay;
  world.events.push({ type: seen ? 'witness' : 'rumor', id: actor.id, amount });
  if (actor.infamy >= SPEC.penaltyAt) {
    actor.infamy = SPEC.penaltyReset;
    actor.lock = { kind: 'penalty', left: SPEC.penaltyTime };
    actor.motion = null;
    actor.stats.penalties += 1;
    if (world.referee.markedId === actor.id) clearMark(world);
    world.events.push({ type: 'penalty', id: actor.id });
  } else if (actor.infamy >= SPEC.markAt) {
    world.referee.markedId = actor.id;
    world.referee.markLeft = TUNE.markTime;
    world.events.push({ type: 'mark', id: actor.id });
  }
}
