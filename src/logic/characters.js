// aggression: 犯則に踏み切る率 / caution: 視界内では我慢する率（AIの性格付け）
export const CHARACTERS = {
  dogu: { aggression: 0.3, caution: 0.95 },
  pyoko: { aggression: 0.35, caution: 0.6 },
  tanukeru: { aggression: 0.25, caution: 0.85 },
  hariki: { aggression: 0.9, caution: 0 },
  puko: { aggression: 0.25, caution: 0.3 },
  kuroe: { aggression: 0.3, caution: 0.75 },
};
export const CHARACTER_IDS = Object.keys(CHARACTERS);
