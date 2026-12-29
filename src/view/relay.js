// メニューでキャラが入れ替わるときの、走り去りと走り込み。位置と速さだけを決める（描画はしない）。
// 次へ（way 1）なら全員が左へ走る：今のキャラは左へ去り、次のキャラが右から来る。前へ（-1）は逆。
// 毎コマ、今の位置と速さから続きを決めるので、途中で何度切り替えても、その場から走り直す
const { abs, sign, sqrt, max, min, ceil } = Math;
const TICK = 1 / 120;
export const PACE = {
  speed: 2.5, // 1秒に走る距離（画面の端までの長さを1とする）。画面の幅が違っても、かかる時間はほぼ同じ
  rush: 0.2, // 走り出しから全速までの秒数
  brake: 0.24, // 全速から止まるまでの秒数
};
const LANE = 24; // 走る間は、壁ぎわの物に当たらないよう手前を通る

export function createRelay() {
  let list = []; // { id, x: 立ち位置からのずれ, v, y: 手前へのずれ, out: 走り去る向き（0なら立ち位置へ向かう） }
  let span = { left: -240, right: 240 }; // 画面の外に出きる位置
  const find = (id) => list.find((r) => r.id === id);

  function move(r, h) {
    const far = max(-span.left, span.right);
    const top = far * PACE.speed;
    const stop = top / PACE.brake;
    // 立ち位置へは、ちょうど止まれる速さまで落としながら近づく
    const want = r.out ? r.out * top : -sign(r.x) * min(top, sqrt(2 * stop * abs(r.x)));
    const limit = (sign(want) === sign(r.v) && abs(want) > abs(r.v) ? top / PACE.rush : stop * 1.6) * h;
    r.v += max(-limit, min(limit, want - r.v));
    const was = r.x;
    r.x += r.v * h;
    if (!r.out && (abs(r.x) < 0.6 || was * r.x < 0) && abs(r.v) < top * 0.25) r.x = r.v = 0;
    const lane = LANE * min(1, abs(r.x) / 50) + (r.out ? 12 : 0); // 去る側はさらに手前。すれ違っても重なりにくい
    r.y += (lane - r.y) * min(1, h * 9);
    if (!r.out && !r.x && r.y < 0.3) r.y = 0;
  }
  const outside = (r) => (r.x <= span.left && r.out < 0) || (r.x >= span.right && r.out > 0);

  return {
    // 走らせずに、その場に立たせる（画面を開いたとき、動きを減らす設定のとき）
    stand(id) { list = [{ id, x: 0, v: 0, y: 0, out: 0 }]; },
    // id に交代する。画面にまだ残っていれば、そこから引き返す
    call(id, way) {
      const to = way < 0 ? 1 : -1;
      for (const r of list) if (r.id !== id && !r.out) r.out = to;
      // まだ画面の外にいるうちに次へ替わったキャラは、出てこない
      list = list.filter((r) => r.id === id || (r.x > span.left && r.x < span.right));
      const back = find(id);
      if (back) back.out = 0;
      else {
        const x = to < 0 ? span.right : span.left;
        list.push({ id, x, v: to * max(-span.left, span.right) * PACE.speed, y: LANE, out: 0 });
      }
    },
    // dt だけ進めて、画面にいる全員を返す。run: 走りの強さ 0〜1（1が全速）
    step(dt, next = span) {
      span = next;
      const n = ceil(dt / TICK);
      for (let i = 0; i < n; i++) for (const r of list) move(r, dt / n);
      if (n) list = list.filter((r) => !outside(r));
      const top = max(-span.left, span.right) * PACE.speed;
      return list.map((r) => {
        const run = min(1, abs(r.v) / top);
        // 速いほど真横を向き、止まりながら正面へ向き直る
        return { id: r.id, x: r.x, y: r.y, run, home: !r.out && !r.x, leaving: r.out !== 0, face: { x: r.v / top, y: max(0.14, 1 - run * 1.6) } };
      });
    },
    leaving: (id) => Boolean(find(id)?.out),
  };
}
