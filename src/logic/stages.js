// tall:false の障害物は低いので、通れないが視界はさえぎらない。
// 鉄棒ジム（gym）は背が高いが、すき間から向こうが見える。
const box = (kind, x, y, w, h, tall = true) => ({ kind, x, y, w, h, tall });

export const SCHOOLYARD = {
  id: 'schoolyard',
  bounds: { x: 24, y: 72, w: 912, h: 444 },
  obstacles: [
    box('shed', 120, 135, 130, 62),
    box('hedge', 345, 130, 34, 112),
    box('gym', 440, 262, 112, 74, false),
    box('tree', 640, 140, 40, 34),
    box('shed', 770, 185, 96, 62),
    box('tree', 215, 300, 40, 34),
    box('hedge', 610, 415, 150, 32),
    box('tree', 765, 335, 40, 34),
    box('tires', 330, 400, 96, 26, false),
    box('flowers', 100, 420, 104, 28, false),
    box('tires', 520, 185, 60, 26, false),
  ],
  patrol: [
    [412, 240], [405, 268], [300, 270], [280, 370], [470, 370], [580, 385],
    [710, 350], [700, 230], [590, 235], [500, 240],
  ],
  spawns: [
    [480, 225], [80, 110], [880, 110], [80, 490], [890, 440], [470, 480],
  ],
};
