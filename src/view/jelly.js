// ぐにゃぐにゃの素。体の各部をばねでつなぎ、動きに遅れ・行き過ぎ・余韻を付ける（見た目だけ。描画にも依存しない）。
const { max, min, exp, sqrt } = Math;

// ばね。x が目標 to を追い、行き過ぎてから落ち着く。rate: 速さ / damp: 1未満で揺れが残る
// コマ落ちしても暴れないよう、細かく刻んで進める
const TICK = 1 / 120;
export const spring = (x = 0) => ({ x, v: 0 });
export function pull(s, to, rate, damp, dt) {
  const n = Math.ceil(dt / TICK);
  const h = n ? dt / n : 0;
  for (let i = 0; i < n; i++) {
    s.v += (rate * rate * (to - s.x) - 2 * damp * rate * s.v) * h;
    s.x += s.v * h;
  }
  return s.x;
}

// 体重移動：足（go: 0〜1.5）に体が遅れてついてくる。走り出しは後ろへ残り、止まると前へつんのめる
export const weight = (s, go, dt) => max(-0.6, min(0.6, (pull(s, go, 9, 0.42, dt) - go) * 0.55));

// つぶれ：強さ power の衝撃を与えると、体が沈み、弾んで戻る。負の値なら伸びる
export const bump = (s, power) => { s.v += power * 24; };
export const sink = (s, dt) => max(-0.24, min(0.42, pull(s, 0, 21, 0.2, dt)));

// 溜め：出の早い動作の前に、一瞬だけ反対へ引く。1 → 0
const WIND = 0.075;
export const windup = (since) => max(0, 1 - since / WIND) ** 0.5;

// 気絶の崩れ方。0: 立っている → 1: 骨が抜けたように座り込む（一度深く沈んでから戻る）
export const slump = (since) => 1 - exp(-since * 9) * (1 - min(1, since * 3));

// 当たった瞬間のスロー。進む時間の速さ（1 が普通）を返す。続けざまに当てても、間を空ける
export const SLOW = { hold: 0.13, ease: 0.16, rate: 0.12, gap: 1.2 };
export function createSlow() {
  let since = Infinity;
  return {
    hit() { if (since > SLOW.gap) since = 0; },
    reset() { since = Infinity; },
    get active() { return since < SLOW.hold + SLOW.ease; },
    // raw: 実際に過ぎた時間
    scale(raw) {
      const k = min(1, max(0, (since - SLOW.hold) / SLOW.ease));
      since += raw;
      return SLOW.rate + (1 - SLOW.rate) * sqrt(k) * k;
    },
  };
}
