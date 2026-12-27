// ゲームの数値はすべてここに集約する（暫定採用）。距離の単位はワールドpx、時間は秒。

// 指示書「11. 数値一覧」で指定されている値
export const SPEC = {
  roundTime: 90,
  staminaMax: 100,
  dashCost: 20, // 毎秒
  infamyMax: 100,
  infamyDecay: 2, // 毎秒
  infamyDecayDelay: 3, // 目撃直後に減衰しない時間
  markAt: 50,
  penaltyAt: 100,
  penaltyTime: 5,
  penaltyReset: 30,
  punch: { stamina: 30, infamy: 35, stun: 2, missStiff: 0.4, cooldown: 3 },
  slide: { stamina: 25, infamy: 30, stun: 1.5, wallFall: 0.8 },
};

// 指示書に値がないため補った仮の値（REPORT.md に一覧あり）
export const TUNE = {
  radius: 13,
  runnerSpeed: 150,
  oniSpeed: 152,
  dashMul: 1.55,
  staminaRegenMove: 9,
  staminaRegenIdle: 16,
  exhaustedUntil: 15, // スタミナ切れ後、ここまで回復しないとダッシュ再開不可
  tagRange: 30,
  countdown: 3, // 開始時に鬼が動けない時間
  newOniFreeze: 1.5, // 交代直後の鬼が動けない時間
  noTagBack: 3, // 直前の鬼へタッチし返せない時間
  wakeGuard: 1, // 鬼が起き上がった直後、犯則が効かない時間（連続ハメ防止）
  punchRange: 66,
  punchShow: 0.25,
  slideTime: 0.45,
  slideSpeed: 340,
  slideHitRange: 38,
  slideCooldown: 2.5,
  markTime: 8,
};

export const REFEREE = {
  speed: 90,
  markSpeed: 120,
  keepDistance: 90,
  viewRange: 450,
  viewHalfAngle: 0.7,
  turnRate: 2.2,
  scanSwing: 0.9,
  scanFreq: 1.2,
};
