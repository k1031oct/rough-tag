// 元のゲーム（src/logic）を決まった種と入力で動かし、途中の状態を1行ずつ書き出す。
// 三角関数などの最後の桁は処理系で違うので、両側とも決まった桁で丸めてから比べる（compare.luau も同じ）。
const ROUND = 1e9;
const round = (v) => Math.floor(v * ROUND + 0.5) / ROUND;
for (const f of ['sin', 'cos', 'atan2', 'exp']) {
  const was = Math[f];
  Math[f] = (...a) => round(was(...a));
}
Math.hypot = (x, y) => Math.sqrt(x * x + y * y);

const { createWorld, step } = await import('../../../src/logic/world.js');
const { STAGES, STAGE_IDS } = await import('../../../src/logic/stages.js');
const { CHARACTER_IDS } = await import('../../../src/logic/characters.js');
const { createRng } = await import('../../../src/logic/rng.js');

const n = (v) => (v === Infinity ? 'inf' : (Math.floor(v * 1e4 + 0.5) / 1e4 || 0).toFixed(4));
const out = [];
const [from, to] = process.argv.slice(2).map(Number);
for (let seed = from; seed <= to; seed++) {
  const stageId = STAGE_IDS[seed % 5];
  const mode = seed % 2 ? 'run' : 'oni';
  const playerId = CHARACTER_IDS[Math.floor(seed / 2) % 6];
  const perks = seed % 3 ? {} : { regen: 1.5, dash: 0.7, zone: 1.4, decay: 2, hop: 0.5, mash: 1.5, rise: 1.3, mire: 0.5 };
  const common = ['rocket', 'trap', 'phase', 'lure', 'reach'][seed % 5];
  const world = createWorld({ seed, mode, playerId, common, perks, stage: STAGES[stageId], grudges: seed % 4 ? {} : { dogu: playerId, kuroe: playerId } });
  const hand = createRng(seed + 1000);
  out.push(`# ${seed} ${mode} ${stageId} ${playerId} ${common} ${seed % 3 ? 0 : 1} ${seed % 4 ? 0 : 1}`);
  let input = { x: 0, y: 0 };
  for (let i = 0; world.phase !== 'over' && i < 60 * 100; i++) {
    // でたらめな操作。0.25秒ごとに向きを変え、ときどき犯則やジャンプをする
    if (i % 15 === 0) {
      const a = Math.floor(hand() * 8) / 8 * Math.PI * 2;
      const go = hand() < 0.85;
      input = { x: go ? Math.cos(a) : 0, y: go ? Math.sin(a) : 0, dash: hand() < 0.4 };
    }
    const me = world.actors.find((a) => a.isPlayer);
    const slots = me.role === 'out' ? ['lob'] : [...me.loadout[me.role], 'special', 'taunt', 'seize'];
    const roll = hand();
    const now = { ...input, foul: roll < 0.03 ? slots[Math.floor(hand() * slots.length)] : null, jump: roll > 0.98, emote: roll > 0.5 && roll < 0.51 };
    now.press = Boolean(now.foul || now.jump);
    now.aim = { x: 0, y: 1 };
    step(world, now);
    for (const e of world.events) out.push(`${i} ${e.type} ${e.id ?? '-'} ${e.kind ?? '-'} ${e.targetId ?? e.by ?? '-'} ${e.paid ?? e.amount ?? '-'}`);
    if (i % 60 === 0) {
      out.push(`${i} ${n(world.referee.x)} ${n(world.referee.y)} ${n(world.referee.view)} ${world.actors.map((a) => `${n(a.x)},${n(a.y)},${n(a.z)},${n(a.stamina)},${n(a.infamy)},${a.role},${a.lock?.kind ?? '-'},${a.zone ?? '-'}`).join(' ')}`);
    }
  }
  const r = world.result;
  out.push(`= ${r.outcome} ${r.rank} ${r.caught} ${n(r.survived)} ${r.fouls} ${r.unseenFouls} ${r.penalties} ${r.taunts} ${r.tricks} ${CHARACTER_IDS.map((id) => r.grudges[id] ?? '-').join(' ')}`);
}
console.log(out.join('\n'));
