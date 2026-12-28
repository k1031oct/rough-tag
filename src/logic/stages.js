// ステージの定義。部品を並べるだけで、当たり判定・AI・3D表示のすべてに反映される。
//
// obstacles（矩形の障害物）
//   tall: 視界をさえぎる。乗れない。tall:false は視界を通す
//   top: 上面の高さ。34以下ならジャンプで乗れる・越えられる（TERRAIN.hop）
//   climb: 押し続けるとよじ登れる
//   rise: { axis, from, to } 坂。軸の向きに高さが from → to と変わる。高い側は台の縁に付ける
//   slick: 坂の上に立つと低い側へ滑り降りる（滑り台）
//   round / spin: 丸い遊具 / 触れた者を弾く
// zones（通り抜けられる場所）
//   bush: 矩形の茂み。視界を通さない / puddle: 楕円の水たまり。走り込むと転ぶ
const box = (kind, x, y, w, h, tall = true, extra = {}) => ({ kind, x, y, w, h, tall, ...extra });
const low = (kind, x, y, w, h, top, extra = {}) => box(kind, x, y, w, h, false, { top, ...extra });
const ramp = (kind, x, y, w, h, axis, from, to, extra = {}) => box(kind, x, y, w, h, false, { rise: { axis, from, to }, ...extra });
const bush = (x, y, w, h) => ({ kind: 'bush', x, y, w, h });
const puddle = (x, y, rx, ry) => ({ kind: 'puddle', x, y, rx, ry });

export const SCHOOLYARD = {
  id: 'schoolyard',
  bounds: { x: 24, y: 72, w: 912, h: 444 },
  obstacles: [
    box('shed', 120, 135, 130, 62),
    box('hedge', 345, 130, 34, 112),
    // ジャングルジムと滑り台：よじ登って、東側へ滑り降りる
    low('gym', 440, 262, 112, 74, 48, { climb: true }),
    ramp('chute', 552, 284, 92, 30, 'x', 48, 0, { slick: true }),
    // 朝礼台とスロープ
    low('podium', 500, 438, 70, 44, 30),
    ramp('ramp', 436, 442, 64, 36, 'x', 0, 30),
    low('spinner', 102, 282, 56, 56, 44, { round: true, spin: true }),
    box('tree', 640, 140, 40, 34),
    box('shed', 770, 185, 96, 62),
    box('tree', 215, 300, 40, 34),
    box('hedge', 610, 415, 150, 32),
    box('tree', 765, 335, 40, 34),
    low('tires', 330, 400, 96, 26, 18),
    low('flowers', 100, 420, 104, 28, 12),
    low('tires', 520, 185, 60, 26, 18),
  ],
  zones: [
    bush(36, 212, 66, 50), bush(698, 88, 84, 46), bush(590, 460, 90, 46),
    puddle(297, 175, 36, 32), puddle(862, 312, 44, 30),
  ],
  patrol: [
    [412, 240], [405, 268], [300, 270], [280, 370], [470, 370], [580, 385],
    [710, 350], [700, 230], [590, 235], [500, 240],
  ],
  spawns: [
    [480, 225], [80, 110], [880, 110], [80, 490], [890, 440], [395, 485],
  ],
};
