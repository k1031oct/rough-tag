// あがき：鬼に触れられても、すぐには捕まらない。短いもがき時間の間に、印が当たりの中に来た瞬間を
// 狙って1回だけ操作し、当たれば振りほどいて逃げ直せる。外す・間に合わないと捕獲が確定する。
// プレイヤーもAIも同じ当たり判定を使う（AIは狙いにばらつきがある）。
import { FOULS, SPEC, STRUGGLE as S } from './config.js';
import { clamp, norm } from './geometry.js';
import { creditCapture, instant, stopMotion, succeed } from './fouls.js';

// 倒れている・足止め中の相手は、もがけない
const HELPLESS = new Set(['stun', 'fall', 'penalty', 'count']);

// 鬼が触れた。capture は捕獲を確定させる処理
export function grab(world, oni, prey, capture) {
  if (world.grab) return;
  creditCapture(world, oni, prey);
  stopMotion(world, oni);
  if (HELPLESS.has(prey.lock?.kind)) {
    capture(world, oni, prey);
    return;
  }
  stopMotion(world, prey);
  const width = (S.tiredZone + (S.zone - S.tiredZone) * (prey.stamina / SPEC.staminaMax)) * S.repeat ** prey.escapes * prey.perks.zone;
  const at = S.from + world.rng() * (S.to - S.from);
  const spread = prey.brain?.struggle ?? 0.4;
  world.grab = {
    oniId: oni.id, preyId: prey.id, t: 0, at, width, capture,
    plan: clamp(at + (world.rng() * 2 - 1) * spread, S.deaf / S.time, 1), // AIが動くつもりの時刻
  };
  oni.lock = { kind: 'grab', left: Infinity };
  prey.lock = { kind: 'held', left: Infinity };
  oni.face = norm(prey.x - oni.x, prey.y - oni.y);
  world.events.push({ type: 'grab', id: prey.id, by: oni.id });
}

// press: プレイヤーがこのステップで何かのボタンを押したか
export function stepGrab(world, press, dt) {
  const g = world.grab;
  if (!g) return;
  const by = (id) => world.actors.find((a) => a.id === id);
  const [oni, prey] = [by(g.oniId), by(g.preyId)];
  if (oni.lock?.kind !== 'grab') { // 仲間が鬼を殴って助けてくれた
    world.grab = null;
    free(oni, prey);
    world.events.push({ type: 'rescue', id: prey.id });
    return;
  }
  g.t += dt;
  const now = g.t / S.time;
  const tried = prey.brain ? now >= g.plan : press && g.t >= S.deaf;
  if (!tried && now < 1) return;
  world.grab = null;
  if (!tried || Math.abs(now - g.at) > g.width / 2) {
    oni.lock = prey.lock = null;
    g.capture(world, oni, prey);
    return;
  }
  const foul = { kind: 'wriggle', by: prey.id, hit: false, seen: false, done: false, credited: false };
  prey.stamina = Math.max(0, prey.stamina - FOULS.wriggle.stamina);
  prey.escapes += 1;
  oni.lock = { kind: 'stiff', left: S.oniStiff };
  free(oni, prey);
  world.events.push({ type: 'wriggle', id: prey.id, by: oni.id });
  succeed(world, foul, oni);
  instant(world, prey, foul); // 見られていれば悪名が付く
}

function free(oni, prey) {
  const away = norm(prey.x - oni.x, prey.y - oni.y);
  prey.lock = null;
  prey.slippery = S.slippery;
  prey.motion = { kind: 'sprint', foul: null, dir: away.x || away.y ? away : { ...prey.face }, left: 0.25, speed: 300 };
  prey.face = { ...prey.motion.dir };
}
