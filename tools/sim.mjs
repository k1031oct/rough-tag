// 強さと駆け引きの目安を測る。プレイヤーをAIに任せ、条件ごとの成績を比べる。
// 使い方: node tools/sim.mjs [試行数] [run|oni]（条件ごとに同じ乱数種を使い、試行を並列に分担する）
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { aiInput, createBrain } from '../src/logic/ai.js';
import { CHARACTER_IDS } from '../src/logic/characters.js';
import { ONI_FOULS, RUNNER_FOULS } from '../src/logic/config.js';
import { createWorld, getPlayer, step, STEP } from '../src/logic/world.js';

const N = Number(process.argv[2] ?? 120);
const CAREFUL = { aggression: 0.8, caution: 1 };
const CASES = [];
for (const mode of process.argv[3] ? [process.argv[3]] : ['run', 'oni']) {
  CASES.push([mode, '犯則なし', { brain: { aggression: 0, caution: 1 } }]);
  CASES.push([mode, '視界を避ける', { brain: CAREFUL }]);
  CASES.push([mode, '視界を無視', { brain: { aggression: 0.8, caution: 0 } }]);
  for (const id of CHARACTER_IDS) CASES.push([mode, `固有のみ ${id}`, { brain: CAREFUL, playerId: id, only: 'special' }]);
  for (const common of mode === 'run' ? RUNNER_FOULS : ONI_FOULS) CASES.push([mode, `共通のみ ${common}`, { brain: CAREFUL, common, only: 'common' }]);
}

function run([mode, , c], from, every) {
  const t = { win: 0, caught: 0, survived: 0, fouls: 0, unseenFouls: 0, penalties: 0, aiPenalties: 0 };
  for (let seed = from; seed <= N; seed += every) {
    const commons = mode === 'run' ? RUNNER_FOULS : ONI_FOULS;
    const w = createWorld({ seed, mode, playerId: c.playerId, common: c.common ?? commons[seed % 5] });
    const me = getPlayer(w);
    const brain = createBrain({ ...c.brain, only: c.only });
    while (w.phase !== 'over') {
      me.brain = brain;
      const input = { ...aiInput(w, me, STEP) };
      me.brain = null;
      step(w, input, STEP);
    }
    const r = w.result;
    if (r.outcome !== 'caught' && r.outcome !== 'timeup') t.win++;
    for (const k of ['caught', 'survived', 'fouls', 'unseenFouls', 'penalties']) t[k] += r[k];
    for (const a of w.actors) if (a !== me) t.aiPenalties += a.stats.penalties;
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
    console.log(`[${mode}] ${name}: ${result} 犯則成功${f('fouls')} 目撃ゼロ${f('unseenFouls')} ペナルティ${f('penalties')} AIペナルティ${f('aiPenalties')}`);
  });
}
