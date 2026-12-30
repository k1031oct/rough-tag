// signature: 固有犯則
// struggle: あがきの狙いのばらつき（小さいほどうまい） / nimble: 遊具に登って逃げるか
// aggression: 犯則に踏み切る率 / caution: 視界内では我慢する率（AIの性格付け）
export const CHARACTERS = {
  dogu: { signature: 'burrow', aggression: 0.3, caution: 0.95, struggle: 0.42, nimble: false },
  pyoko: { signature: 'double', aggression: 0.35, caution: 0.6, struggle: 0.32, nimble: true },
  tanukeru: { signature: 'decoy', aggression: 0.3, caution: 0.85, struggle: 0.36, nimble: true },
  hariki: { signature: 'roll', aggression: 0.9, caution: 0, struggle: 0.45, nimble: false },
  puko: { signature: 'cloud', aggression: 0.3, caution: 0.3, struggle: 0.6, nimble: false },
  kuroe: { signature: 'dive', aggression: 0.35, caution: 0.75, struggle: 0.34, nimble: true },
  wafuru: { signature: 'bark', aggression: 0.55, caution: 0.35, struggle: 0.4, nimble: false },
  myaro: { signature: 'feint', aggression: 0.35, caution: 0.8, struggle: 0.3, nimble: true },
};
export const CHARACTER_IDS = Object.keys(CHARACTERS);

// 1試合に出るのは6体。キャラが何体に増えても、人数と釣り合いは変えない
export const CAST = 6;
// 出る顔ぶれを決める。must（プレイヤーや、予告した鬼）は必ず入れ、残りは order の順に埋める
export function castOf(must, order = CHARACTER_IDS) {
  const picked = new Set([...must, ...order].filter((id) => CHARACTER_IDS.includes(id)).filter((id, i, all) => all.indexOf(id) === i).slice(0, CAST));
  return CHARACTER_IDS.filter((id) => picked.has(id));
}
