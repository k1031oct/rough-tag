// signature: 固有犯則
// aggression: 犯則に踏み切る率 / caution: 視界内では我慢する率（AIの性格付け）
export const CHARACTERS = {
  dogu: { signature: 'burrow', aggression: 0.3, caution: 0.95 },
  pyoko: { signature: 'double', aggression: 0.35, caution: 0.6 },
  tanukeru: { signature: 'decoy', aggression: 0.3, caution: 0.85 },
  hariki: { signature: 'roll', aggression: 0.9, caution: 0 },
  puko: { signature: 'cloud', aggression: 0.3, caution: 0.3 },
  kuroe: { signature: 'dive', aggression: 0.35, caution: 0.75 },
};
export const CHARACTER_IDS = Object.keys(CHARACTERS);
