// 強さと駆け引きの目安を測る。プレイヤーをAIに任せ、条件ごとの成績を比べる。
// 使い方: node tools/sim.mjs [試行数] [run|oni]（条件ごとに同じ乱数種を使い、試行を並列に分担する）
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { aiInput, createBrain } from '../src/logic/ai.js';
import { CHARACTER_IDS } from '../src/logic/characters.js';
import { ONI_FOULS, RUNNER_KIT, SIDELINE, STRUGGLE, TRINKET } from '../src/logic/config.js';
import { SKILLS } from '../src/meta/shop.js';
import { STAGES } from '../src/logic/stages.js';
import { createWorld, getPlayer, step, STEP } from '../src/logic/world.js';

const N = Number(process.argv[2] ?? 120);
const ONLY = process.env.ONLY; // 条件名の一部。例: ONLY=視界 npm run sim 200 run
// 比べるために仕組みを止める。例: OFF=lob,trinket npm run sim 100 oni
if (process.env.OFF?.includes('lob')) SIDELINE.max = 0;
if (process.env.OFF?.includes('trinket')) TRINKET.chance = 0;
const stage = STAGES[process.env.STAGE ?? 'schoolyard']; // 例: STAGE=park npm run sim 100 run
const CAREFUL = { aggression: 0.8, caution: 1 };
const CASES = [];
for (const mode of process.argv[3] ? [process.argv[3]] : ['run', 'oni']) {
  CASES.push([mode, '犯則なし', { brain: { aggression: 0, caution: 1 } }]);
  CASES.push([mode, '視界を避ける', { brain: CAREFUL }]);
  CASES.push([mode, '視界を無視', { brain: { aggression: 0.8, caution: 0 } }]);
  for (const s of SKILLS) if (s.perks) CASES.push([mode, `スキル ${s.name.ja}`, { brain: CAREFUL, perks: s.perks }]);
  for (const id of CHARACTER_IDS) CASES.push([mode, `固有のみ ${id}`, { brain: CAREFUL, playerId: id, only: 'special' }]);
  for (const common of mode === 'run' ? [...RUNNER_KIT, 'seize'] : [...ONI_FOULS, 'seize']) CASES.push([mode, `共通のみ ${common}`, { brain: CAREFUL, common, only: common }]);
}

if (ONLY) CASES.splice(0, CASES.length, ...CASES.filter(([, name]) => name.includes(ONLY)));

function run([mode, , c], from, every) {
  const t = { win: 0, caught: 0, survived: 0, fouls: 0, unseenFouls: 0, penalties: 0, aiPenalties: 0, escapes: 0, aiEscapes: 0, grabs: 0, slip: 0, drop: 0, fling: 0, chute: 0, jump: 0, seize: 0, shield: 0, unhand: 0, tricks: 0, spill: 0, pickup: 0, pitch: 0, pitchHit: 0, pitchMe: 0, lob: 0, lobHit: 0, lobMe: 0, kinds: {} };
  for (let seed = from; seed <= N; seed += every) {
    const w = createWorld({ seed, mode, stage, playerId: c.playerId, perks: c.perks, common: c.common ?? ONI_FOULS[seed % 5] });
    const me = getPlayer(w);
    let beat = 0;
    const brain = createBrain({ ...c.brain, only: c.only });
    while (w.phase !== 'over') {
      me.brain = brain;
      const input = { ...aiInput(w, me, STEP) };
      const g = w.grab;
      input.press = me.lock?.kind === 'seized' ? ++beat % 12 === 0 : g?.preyId === me.id && g.t / STRUGGLE.time >= g.plan; // 掴まれたら毎秒5回の連打
      input.skip = true; // 捕まったら、その時点の成績で終える
      me.brain = null;
      step(w, input, STEP);
      for (const e of w.events) if ((e.type === 'foul' || e.type === 'hit') && (e.kind === 'pitch' || e.kind === 'lob')) {
        t[e.type === 'foul' ? e.kind : `${e.kind}Hit`]++;
        if (e.type === 'hit' && e.targetId === me.id) t[`${e.kind}Me`]++;
      } else if (e.type in t || e.type === 'grab') { t[e.type === 'grab' ? 'grabs' : e.type]++; } else if (e.type === 'trick' && e.id === me.id && e.paid) t.kinds[e.kind] = (t.kinds[e.kind] ?? 0) + 1;
    }
    const r = w.result;
    if (r.outcome !== 'caught' && r.outcome !== 'timeup') t.win++;
    for (const k of ['caught', 'survived', 'fouls', 'unseenFouls', 'penalties', 'tricks']) t[k] += r[k];
    t.escapes += me.escapes;
    for (const a of w.actors) if (a !== me) { t.aiPenalties += a.stats.penalties; t.aiEscapes += a.escapes; }
  }
  return t;
}

if (process.send) {
  const [, , , , from, every] = process.argv;
  process.send(CASES.map((c) => run(c, Number(from), Number(every))), () => process.disconnect());
} else {
  const cores = availableParallelism();
  const parts = await Promise.all(Array.from({ length: cores }, (_, i) => new Promise((ok, ng) => {
    fork(new URL(import.meta.url), [N, process.argv[3] ?? '', i + 1, cores]).once('message', ok).once('error', ng);
  })));
  CASES.forEach(([mode, name], i) => {
    const f = (k, d = 2, m = 1) => ((parts.reduce((s, p) => s + p[i][k], 0) / N) * m).toFixed(d);
    const result = mode === 'run' ? `逃げ切り${f('win', 0, 100)}% 生存${f('survived', 0)}秒` : `捕獲${f('caught')}体 全捕獲${f('win', 0, 100)}% ${f('survived', 0)}秒`;
    console.log(`[${mode}] ${name}: ${result} 犯則成功${f('fouls')} 目撃ゼロ${f('unseenFouls')} ペナルティ${f('penalties')} AIペナルティ${f('aiPenalties')}｜つかみ${f('grabs', 1)} ふりほどき 自分${f('escapes')} AI${f('aiEscapes')}｜転倒(水)${f('slip', 1)} 落下${f('drop')} 弾かれ${f('fling', 1)} 滑り台${f('chute', 1)} ジャンプ${f('jump', 0)}｜掴み${f('seize', 1)} 盾${f('shield')} 振りほどかれ${f('unhand')}｜小物 落ちた${f('spill')} 拾った${f('pickup')} 投げた${f('pitch')} 命中${f('pitchHit')}（自分に${f('pitchMe')}）｜場外 投げた${f('lob')} 命中${f('lobHit')}（自分に${f('lobMe')}）｜ギミック${f('tricks', 1)}点 ${JSON.stringify(parts.reduce((s, p) => { for (const k in p[i].kinds) s[k] = (s[k] ?? 0) + p[i].kinds[k]; return s; }, {}))}`);
  });
}
