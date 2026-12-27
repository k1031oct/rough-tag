// 犯則の駆け引きの目安を測る。プレイヤーをAIに任せ、方針ごとの成績を比べる。
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { aiInput, createBrain } from '../src/logic/ai.js';
import { canFoul } from '../src/logic/fouls.js';
import { dist } from '../src/logic/geometry.js';
import { canSee } from '../src/logic/referee.js';
import { createWorld, getPlayer, step, STEP } from '../src/logic/world.js';

// 使い方: node tools/sim.mjs [試行数]（方針ごとに同じ乱数種を使い、試行を並列に分担する）
const N = Number(process.argv[2] ?? 200);
const POLICIES = {
  棒立ち: 'idle',
  犯則なし: { aggression: 0, caution: 1 },
  視界を避けて犯則: { aggression: 0.8, caution: 1 },
  視界を無視して犯則: { aggression: 0.8, caution: 0 },
  連打_視界は避ける: { aggression: 0.8, caution: 1, spam: true },
  連打_視界を無視: { aggression: 0.8, caution: 0, spam: true },
};
const KEYS = ['escaped', 'survived', 'fouls', 'unseenFouls', 'penalties', 'tries', 'seen', 'tags', 'aiFouls', 'aiPenalties'];

// 逃走AIの判断でプレイヤーを動かす。spam は鬼が近い間、使える限りスライディングを出し続ける。
function playAs(w, me, brain) {
  const input = { ...aiInput(w, { ...me, brain }, STEP) };
  if (brain.spam && canFoul(w, me, 'slide') && dist(me, w.actors.find((a) => a.role === 'oni')) < 260
    && !(brain.caution && canSee(w, me))) input.slide = true;
  return input;
}

function run(p, from, every) {
  const t = Object.fromEntries(KEYS.map((k) => [k, 0]));
  for (let seed = from; seed <= N; seed += every) {
    const w = createWorld({ seed });
    const me = getPlayer(w);
    const brain = p === 'idle' ? null : createBrain(p);
    while (w.phase !== 'over') {
      step(w, brain ? playAs(w, me, brain) : undefined, STEP);
      for (const e of w.events) {
        if (e.type === 'tag') t.tags++;
        if (e.type === 'foul' && e.id === w.playerId) t.tries++;
        if (e.type === 'witness' && e.id === w.playerId) t.seen++;
      }
    }
    const r = w.result;
    if (r.outcome === 'escaped') t.escaped++;
    for (const k of ['survived', 'fouls', 'unseenFouls', 'penalties']) t[k] += r[k];
    for (const a of w.actors) {
      if (a === getPlayer(w)) continue;
      t.aiPenalties += a.stats.penalties;
      t.aiFouls += a.stats.fouls;
    }
  }
  return t;
}

if (process.send) {
  const [, , , from, every] = process.argv;
  process.send(Object.values(POLICIES).map((p) => run(p, Number(from), Number(every))), () => process.disconnect());
} else {
  const cores = availableParallelism();
  const parts = await Promise.all(Array.from({ length: cores }, (_, i) => new Promise((ok, ng) => {
    fork(new URL(import.meta.url), [N, i + 1, cores]).once('message', ok).once('error', ng);
  })));
  Object.keys(POLICIES).forEach((name, i) => {
    const f = (k, m = 1) => ((parts.reduce((s, p) => s + p[i][k], 0) / N) * m).toFixed(m === 1 ? 2 : 0);
    console.log(`${name}: 逃げ切り${f('escaped', 100)}% 生存${f('survived')}秒 犯則${f('tries')}回(目撃${f('seen')}・成功${f('fouls')}・目撃ゼロ成功${f('unseenFouls')}) ペナルティ${f('penalties')} | 全体タッチ${f('tags')} AI犯則${f('aiFouls')} AIペナルティ${f('aiPenalties')}`);
  });
}
