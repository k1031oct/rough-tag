// ゲームの数値はすべてここに集約する（暫定採用）。距離の単位はワールドpx、時間は秒。

// 指示書で値が指定されているもの
export const SPEC = {
  roundTime: 90,
  rounds: 3,
  staminaMax: 100,
  dashCost: 20, // 毎秒
  infamyMax: 100,
  infamyDecay: 2, // 毎秒
  infamyDecayDelay: 3, // 目撃直後に減衰しない時間
  markAt: 50,
  penaltyAt: 100,
  penaltyTime: 5,
  penaltyReset: 30,
};

// 犯則の定義。「仮」の印がある項目は指示書に値がなく補ったもの（REPORT.md に一覧あり）。
// 仮の項目：range / time / speed / cooldown（パンチの3秒を除く）と、固有犯則の stamina
export const FOULS = {
  // 共通：逃げる側
  punch: { side: 'runner', stamina: 30, infamy: 35, stun: 2, missStiff: 0.4, cooldown: 3, range: 66 },
  slide: { side: 'runner', stamina: 25, infamy: 30, stun: 1.5, wallFall: 0.8, cooldown: 2.5, range: 38, time: 0.45, speed: 340 },
  sand: { side: 'runner', stamina: 15, infamy: 20, blind: 3, cooldown: 4, range: 130, halfAngle: 0.6 },
  push: { side: 'runner', stamina: 20, infamy: 25, cooldown: 4, range: 62, time: 0.32, speed: 320, missStiff: 0.3 /* 仮 */ },
  kick: { side: 'runner', stamina: 10, infamy: 15, cooldown: 3, range: 34, speed: 270, rollTime: 1.1, restTime: 4, stagger: 0.5 /* 仮 */ },
  // 共通：鬼側
  rocket: { side: 'oni', stamina: 40, infamy: 30, wallStun: 1.2, cooldown: 4, time: 0.55, speed: 420 },
  trap: { side: 'oni', stamina: 20, infamy: 20, trip: 1, max: 2, cooldown: 1.5, range: 20, armTime: 0.7 },
  phase: { side: 'oni', stamina: 35, infamy: 35, unseenInfamy: 10, cooldown: 4, time: 0.6, speed: 300 },
  lure: { side: 'oni', stamina: 15, infamy: 25, cooldown: 6, range: 290, time: 2.2, giveUp: 80 },
  reach: { side: 'oni', stamina: 25, infamy: 30, missStiff: 0.6, cooldown: 3, range: 82 },
  // キャラ固有（鬼でも逃げる側でも使える）
  burrow: { side: 'any', stamina: 35, infamy: 30, trip: 1.5 /* 仮 */, time: 2, cooldown: 7, range: 46, speed: 270 },
  double: { side: 'any', stamina: 25, infamy: 30, cooldown: 5, window: 1 }, // 1段目は slide と同じ
  slide2: { side: 'any', stamina: 25, infamy: 40, stun: 1.5, wallFall: 0.8, range: 38, time: 0.45, speed: 340 },
  decoy: { side: 'any', stamina: 15, infamy: 20, time: 3, cooldown: 8, range: 270 },
  roll: { side: 'any', stamina: 25, infamy: 35, stun: 1.5, dizzy: 0.5, cooldown: 4, range: 42, time: 0.6, speed: 270 },
  cloud: { side: 'any', stamina: 25, infamy: 30, time: 3, wobble: 2, cooldown: 8, range: 52 },
  dive: { side: 'any', stamina: 25, infamy: 35, stun: 1, cooldown: 4, range: 36, time: 0.5, speed: 400, aim: 210, missStiff: 0.3 /* 仮 */ },
};
export const RUNNER_FOULS = ['punch', 'slide', 'sand', 'push', 'kick'];
export const ONI_FOULS = ['rocket', 'trap', 'phase', 'lure', 'reach'];

// 指示書に値がないため補った仮の値（REPORT.md に一覧あり）
export const TUNE = {
  radius: 13,
  runnerSpeed: 150,
  oniSpeed: 152,
  huntedSpeed: 160, // おにモードの逃走者。人数が減る一方なので、少し速くして釣り合いを取る
  dashMul: 1.55,
  staminaRegenMove: 9,
  staminaRegenIdle: 16,
  exhaustedUntil: 15, // スタミナ切れ後、ここまで回復しないとダッシュ再開不可
  tagRange: 30,
  countdown: 3, // 開始時に鬼が動けない時間
  newOniFreeze: 1.5, // 交代直後の鬼が動けない時間
  noTagBack: 3, // 直前の鬼へタッチし返せない時間
  wakeGuard: 1, // 起き上がった直後、犯則が効かない時間（連続ハメ防止）
  gestureTime: 0.25, // 犯則のしぐさを見せる時間
  markTime: 8,
  propRadius: 14,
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

// 評価とポイント（仮の配分）
export const SCORE = {
  // 星：ラウンドの成果（逃げ切り or 捕獲の割合）と犯則の巧拙を足した値で決める
  roundWeight: 2,
  foul: 0.4,
  foulCap: 6, // 犯則稼ぎで星が決まらないよう、数える上限
  unseen: 0.25,
  penalty: 1,
  star3: 5.5,
  star2: 3,
  // わるだくみポイント
  escapePoints: 100,
  perSecond: 1,
  catchPoints: 30,
  sweepPoints: 100,
  foulPoints: 10,
  unseenPoints: 10,
  penaltyPoints: 20,
  starPoints: 50,
};
