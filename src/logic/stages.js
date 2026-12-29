// ステージの定義。部品を並べるだけで、当たり判定・AI・3D表示のすべてに反映される。
//
// obstacles（矩形の障害物）
//   tall: 視界をさえぎる。乗れない。tall:false は視界を通す
//   top: 上面の高さ。34以下ならジャンプで乗れる・越えられる（TERRAIN.hop）
//   climb: 押し続けるとよじ登れる
//   rise: { axis, from, to } 坂。軸の向きに高さが from → to と変わる。高い側は台の縁に付ける
//   slick: 坂の上に立つと低い側へ滑り降りる（滑り台）
//   round / spin: 丸い遊具 / 触れた者を弾く
//   jet: 噴水。決まった間隔で水が上がり、上にいる者を吹き飛ばす。上がっている間は視線を通さない
//   tier: 段の上の方。一度には上がれないが、手前の段から順に上がれる（AIの経路用）
// zones（通り抜けられる場所）
//   bush: 矩形の茂み。視界を通さない（look: 'curtain' は見た目だけが幕になる） / puddle: 楕円の水たまり。走り込むと転ぶ
//   canopy: 木の上の葉の中。登っている者だけが隠れる / pond: 楕円の池。足が遅くなる
//   sandbox: 砂場。足が少し遅くなり、砂かけが強くなる / wax: 滑る床。曲がりにくく、スライディングが伸びる
//   mat: 転んでも早く起き上がれる / spring: 踏切板。走り込むと高く跳ぶ
// 3つのステージは同じ広さ（bounds）にそろえる。show: 結果画面でキャラが立つ、開けた場所
const box = (kind, x, y, w, h, tall = true, extra = {}) => ({ kind, x, y, w, h, tall, ...extra });
const low = (kind, x, y, w, h, top, extra = {}) => box(kind, x, y, w, h, false, { top, ...extra });
const ramp = (kind, x, y, w, h, axis, from, to, extra = {}) => box(kind, x, y, w, h, false, { rise: { axis, from, to }, ...extra });
const bush = (x, y, w, h) => ({ kind: 'bush', x, y, w, h });
const oval = (kind, x, y, rx, ry) => ({ kind, x, y, rx, ry });
const puddle = (x, y, rx, ry) => oval('puddle', x, y, rx, ry);
const area = (kind, x, y, w, h, extra = {}) => ({ kind, x, y, w, h, ...extra });
const BOUNDS = { x: 24, y: 72, w: 912, h: 444 };

export const SCHOOLYARD = {
  id: 'schoolyard',
  bounds: BOUNDS,
  show: [290, 480],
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

// 公園：ひょうたん池の橋、噴水、登れる木、砂場
export const PARK = {
  id: 'park',
  bounds: BOUNDS,
  show: [440, 486],
  obstacles: [
    low('fountain', 438, 248, 84, 84, 14, { round: true, jet: true }),
    low('bridge', 209, 240, 32, 120, 8),
    low('climbtree', 640, 178, 50, 50, 48, { climb: true }),
    low('climbtree', 300, 128, 50, 50, 48, { climb: true }),
    box('kiosk', 770, 120, 92, 58),
    box('hedge', 90, 150, 120, 30),
    box('hedge', 610, 330, 32, 100),
    box('tree', 475, 130, 40, 34),
    box('tree', 840, 330, 40, 34),
    box('tree', 330, 395, 40, 34),
    low('bench', 552, 140, 22, 78, 16),
    low('bench', 420, 400, 86, 22, 16),
    low('bench', 760, 250, 86, 22, 16),
    low('flowers', 110, 420, 110, 28, 12),
  ],
  zones: [
    oval('pond', 160, 300, 64, 54), oval('pond', 290, 300, 64, 54),
    area('canopy', 640, 178, 50, 50), area('canopy', 300, 128, 50, 50),
    area('sandbox', 690, 394, 124, 86),
    bush(34, 220, 58, 62), bush(866, 418, 62, 70), bush(385, 80, 78, 44), bush(520, 452, 76, 54),
  ],
  patrol: [
    [400, 200], [540, 235], [585, 300], [575, 385], [540, 382], [400, 372], [388, 215], [260, 210], [262, 96], [365, 92], [368, 170],
  ],
  spawns: [
    [480, 212], [56, 100], [900, 100], [56, 490], [890, 390], [400, 480],
  ],
};

// 体育館：ステージ壇と幕、観覧席、跳び箱と踏切板、マット、ワックスのきいた床
export const GYM = {
  id: 'gym',
  bounds: BOUNDS,
  show: [440, 486],
  obstacles: [
    low('stage', 330, 72, 300, 92, 30),
    ramp('ramp', 266, 88, 64, 54, 'x', 0, 30),
    ramp('ramp', 630, 88, 64, 54, 'x', 30, 0),
    // 観覧席：手前の段から順に上がる。両端の壁は、横から最上段へ突っかからないため
    low('seat', 828, 200, 36, 200, 14), low('seat', 864, 200, 36, 200, 28), low('seat', 900, 200, 36, 200, 42, { tier: true }),
    box('panel', 896, 186, 40, 14), box('panel', 896, 400, 40, 14),
    low('vault', 470, 288, 70, 36, 28),
    low('vault', 122, 262, 36, 66, 28),
    box('lockers', 60, 96, 120, 40),
    box('cart', 240, 232, 62, 42),
    box('cart', 690, 236, 62, 42),
    box('divider', 585, 400, 130, 20),
    box('divider', 372, 380, 20, 92),
    low('bench', 450, 432, 90, 20, 16),
  ],
  zones: [
    area('bush', 336, 78, 72, 50, { look: 'curtain' }), area('bush', 552, 78, 72, 50, { look: 'curtain' }),
    area('spring', 430, 290, 32, 32), area('mat', 548, 276, 92, 60),
    area('spring', 124, 226, 32, 30), area('mat', 100, 336, 80, 70),
    area('mat', 768, 250, 54, 100),
    area('wax', 200, 320, 150, 150), area('wax', 640, 430, 170, 76), area('wax', 400, 180, 150, 60),
  ],
  patrol: [
    [400, 210], [560, 210], [665, 200], [660, 320], [655, 370], [560, 370], [420, 355], [345, 330], [330, 210],
  ],
  spawns: [
    [480, 212], [50, 170], [780, 110], [60, 490], [860, 480], [300, 492],
  ],
};

export const STAGES = { schoolyard: SCHOOLYARD, park: PARK, gym: GYM };
export const STAGE_IDS = Object.keys(STAGES);
