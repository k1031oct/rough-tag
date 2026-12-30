// 1プレイ＝3ラウンドの進行、星評価、スコア。
import { SCORE, SPEC } from './config.js';
import { CHARACTER_IDS, castOf } from './characters.js';
import { STAGES } from './stages.js';
import { createWorld } from './world.js';

// firstOniId: 前のプレイの最後に予告した鬼（続けて遊ぶとき）
// stageId: どのラウンドも同じステージで遊ぶ / rounds: 1プレイのラウンド数（変えるのは体験版だけ）
export function createMatch({ mode, playerId, stageId = 'schoolyard', firstOniId = null, rounds = SPEC.rounds, rng = Math.random }) {
  // 顔ぶれは1プレイ（3ラウンド）の間は変えない。うらみが次のラウンドへ続くため
  const others = CHARACTER_IDS.filter((id) => id !== playerId);
  for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
  const cast = castOf([playerId, mode === 'run' ? firstOniId : null], others);
  const match = { mode, playerId, stageId, rounds, rng, cast, results: [], grudges: {}, nextOniId: null };
  if (mode === 'run' && firstOniId && firstOniId !== playerId) match.nextOniId = firstOniId;
  else drawOni(match);
  return match;
}

// 次のラウンドの最初の鬼。にげろモードではプレイヤー以外から選び、続けて同じ鬼にはしない
function drawOni(match) {
  if (match.mode === 'oni') {
    match.nextOniId = match.playerId;
    return;
  }
  const pool = match.cast.filter((id) => id !== match.playerId && id !== match.nextOniId);
  match.nextOniId = pool[Math.floor(match.rng() * pool.length)];
}

export const isMatchOver = (match) => match.results.length >= match.rounds;

export function startRound(match, common, perks) {
  const world = createWorld({
    seed: Math.floor(match.rng() * 2 ** 32), mode: match.mode, playerId: match.playerId,
    oniId: match.nextOniId, cast: match.cast, common, perks, grudges: match.grudges, stage: STAGES[match.stageId],
  });
  world.round = match.results.length + 1;
  world.rounds = match.rounds;
  return world;
}

export function endRound(match, result) {
  match.results.push(result);
  match.grudges = result.grudges;
  drawOni(match);
}

// marks: 星の基準（変えるのは体験版だけ）
export function evaluate(match, marks = SCORE) {
  const sum = (k) => match.results.reduce((n, r) => n + r[k], 0);
  const t = { fouls: sum('fouls'), unseenFouls: sum('unseenFouls'), penalties: sum('penalties') };
  const run = match.mode === 'run';
  const won = match.results.filter((r) => r.outcome === (run ? 'escaped' : 'sweep')).length;
  const caught = sum('caught');
  const rounds = run ? won : match.results.reduce((n, r) => n + r.caught / r.runners, 0);
  const value = rounds * SCORE.roundWeight + Math.min(t.fouls, SCORE.foulCap) * SCORE.foul
    + Math.min(t.unseenFouls, SCORE.foulCap) * SCORE.unseen - t.penalties * SCORE.penalty;
  const stars = value >= marks.star3 ? 3 : value >= marks.star2 ? 2 : 1;
  const base = run
    ? won * SCORE.escapePoints + sum('survived') * SCORE.perSecond
    : caught * SCORE.catchPoints + won * SCORE.sweepPoints + sum('timeLeft') * SCORE.perSecond;
  const score = Math.max(0, Math.round(base + t.fouls * SCORE.foulPoints + t.unseenFouls * SCORE.unseenPoints
    - t.penalties * SCORE.penaltyPoints + stars * SCORE.starPoints));
  return { ...t, won, caught, value, stars, score, taunts: match.results.reduce((n, r) => n + (r.taunts ?? 0), 0), tricks: match.results.reduce((n, r) => n + (r.tricks ?? 0), 0) };
}
