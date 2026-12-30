// 着せ替えの定義。見た目だけで、性能や当たり判定には影響しない（src/logic からは参照しない）。
// 追加するときは SKINS か ACCESSORIES に1件足すだけでよい。画面とAIの抽選には自動で加わる。
import { ball, box, cone, dome, pill, ring, starGeometry, part, tube } from './shapes.js';

// スキン：colors は「元の色 → 置き換える色」（元の色は characters.js の値）。
// mark は体の模様（textures.js の PATTERNS）、face は顔の線などの上書き。どちらも省略可。
// 持ち物の色（マフラー、ヘルメット、葉っぱなど）は変えず、だれなのかを見分けやすくする。
const skin = (id, ja, en, swatch, colors = {}, extra = {}) => ({ id, name: { ja, en }, swatch, colors, ...extra });

const pyoko = (body, muzzle, paw, inner) => ({ '#fbf6f0': body, '#f8ecea': muzzle, '#f6e9e6': paw, '#f3e3e1': paw, '#f5a3b4': inner });
const dogu = (body, muzzle, belly) => ({ '#8f5533': body, '#a9744d': muzzle, '#c89a6c': belly });
const tanukeru = (body, dark) => ({ '#e0a233': body, '#6f4a26': dark });
const hariki = (spine, light, body, muzzle, paw) => ({ '#6b452c': spine, '#8c6040': light, '#f3dfb6': body, '#f8e8c6': muzzle, '#e2b885': paw, '#cf9d68': paw });
const puko = (body, belly, paw) => ({ '#4b3673': body, '#6d6285': belly, '#352c49': paw });
const kuroe = (body, belly, tuft, wing) => ({ '#223c78': body, '#4a5887': belly, '#3d4973': tuft, '#4d5c8e': wing });
const wafuru = (body, ears, light, inner = '#e8a07c') => ({ '#d9693a': body, '#b34f28': ears, '#fff0d8': light, '#fff2dd': light, '#e8a07c': inner });
const myaro = (body, stripe, light = '#ffffff', inner = '#f5b6c0') => ({ '#8ea3bd': body, '#61748f': stripe, '#ffffff': light, '#f5b6c0': inner });

// season: シーズン報酬で手に入れるまで選べない（meta/season.js の TRACK）
const matsuri = (swatch, colors, extra) => skin('matsuri', 'おまつり', 'Festival', swatch, colors, { season: true, ...extra });
const hoshi = (swatch, colors, extra) => skin('hoshi', 'ほしぞら', 'Starry Night', swatch, colors, { season: true, mark: 'stars', ...extra });
// ショップで買うまで選べない（値段は meta/shop.js の SKIN_GOODS）
const goods = (id, ja, en, swatch, colors, extra) => skin(id, ja, en, swatch, colors, { shop: true, ...extra });

export const SKINS = {
  pyoko: [
    skin('normal', 'いつもの', 'Classic', '#fbf6f0'),
    skin('sakura', 'さくら', 'Sakura', '#ffc6d6', pyoko('#ffc6d6', '#ffe6ec', '#ffb0c6', '#ee6f93')),
    skin('mint', 'ミント', 'Mint', '#a9e6cf', pyoko('#a9e6cf', '#dcf7ec', '#8ad6ba', '#f08fa6'), { mark: 'speckle' }),
    skin('cocoa', 'ココア', 'Cocoa', '#a9744f', pyoko('#a9744f', '#e3c3a0', '#8b5a3b', '#f0a48f'), { mark: 'spots' }),
    skin('sky', 'そらしま', 'Sky Stripe', '#9ccdf4', pyoko('#9ccdf4', '#e2f2fd', '#7db9ea', '#f5a3b4'), { mark: 'stripes' }),
    matsuri('#ffdf6e', pyoko('#ffdf6e', '#fff3c4', '#f7c94a', '#f5836b'), { mark: 'stripes' }),
    goods('ushi', 'うし柄', 'Moo Cow', '#f4f1f2', pyoko('#ffffff', '#ffe3e6', '#6d5a66', '#f5a3b4'), { mark: 'cow' }),
    goods('melon', 'メロンソーダ', 'Melon Soda', '#c2e67c', pyoko('#c2e67c', '#f1fbd6', '#93cc58', '#f58aa0'), { mark: 'dots' }),
    hoshi('#a9b0f0', pyoko('#a9b0f0', '#e8eafc', '#8890e0', '#ffd76e')),
  ],
  dogu: [
    skin('normal', 'いつもの', 'Classic', '#8f5533'),
    skin('stone', '石ころ', 'Stone', '#8b909c', dogu('#8b909c', '#a4a9b4', '#d5d8de'), { mark: 'spots' }),
    skin('sand', '砂山', 'Sandhill', '#d9b071', dogu('#d9b071', '#e8c892', '#f7e6c4')),
    skin('clay', '赤土', 'Clay', '#b4553c', dogu('#b4553c', '#c76e52', '#e9b08f'), { mark: 'stripes' }),
    matsuri('#4f66b0', dogu('#4f66b0', '#6e84c8', '#c9d4f2'), { mark: 'speckle' }),
    goods('moss', 'こけ', 'Moss', '#7f9f55', dogu('#7f9f55', '#9cb873', '#dbe6b4'), { mark: 'cow' }),
    goods('plum', 'うめ', 'Plum', '#c0688a', dogu('#c0688a', '#d58aa5', '#f6d3dd'), { mark: 'dots' }),
    hoshi('#7d66b4', dogu('#7d66b4', '#9c88cc', '#dcd0f2')),
  ],
  tanukeru: [
    skin('normal', 'いつもの', 'Classic', '#e0a233'),
    skin('silver', 'いぶし銀', 'Silver', '#b9bfcc', tanukeru('#b9bfcc', '#4a4f5e')),
    skin('maple', 'もみじ', 'Maple', '#dc6d3a', tanukeru('#dc6d3a', '#6b2a20'), { mark: 'stripes' }),
    skin('matcha', '抹茶', 'Matcha', '#a5b85a', tanukeru('#a5b85a', '#4d5a2a'), { mark: 'speckle' }),
    matsuri('#d8475a', tanukeru('#d8475a', '#54182a'), { mark: 'spots' }),
    goods('ramune', 'ラムネ', 'Ramune', '#86cfe2', tanukeru('#86cfe2', '#2f6480'), { mark: 'dots' }),
    goods('momo', 'もも', 'Peach', '#f5a8ae', tanukeru('#f5a8ae', '#98495e'), { mark: 'check' }),
    hoshi('#6a86d6', tanukeru('#6a86d6', '#28336e')),
  ],
  hariki: [
    skin('normal', 'いつもの', 'Classic', '#8c6040'),
    skin('ruby', 'ルビー', 'Ruby', '#d23c4b', hariki('#a81f30', '#d9485a', '#ffe3d6', '#fff0e8', '#f0a898'), { face: { brow: '#a81f30' } }),
    skin('ocean', 'うみ', 'Ocean', '#2f78c4', hariki('#1f569c', '#4391db', '#e4eefb', '#f3f8ff', '#a9c6ea'), { face: { brow: '#1f569c' } }),
    skin('cactus', 'サボテン', 'Cactus', '#3f9a56', hariki('#2a7440', '#56b06c', '#eaf4cc', '#f6fbe2', '#b9d38c'), { face: { brow: '#2a7440' } }),
    matsuri('#f2b61c', hariki('#d9930a', '#f7c93f', '#fff4d0', '#fffaea', '#f3c78a'), { face: { brow: '#a86a00' } }),
    goods('lava', 'ようがん', 'Lava', '#e2562c', hariki('#43333c', '#e2562c', '#f6cfa8', '#fbe3c6', '#d98a5c'), { face: { brow: '#43333c' }, mark: 'cow' }),
    goods('cotton', 'わたあめ', 'Cotton Candy', '#f2a0cc', hariki('#f2a0cc', '#93cdf2', '#fff1f8', '#fffafd', '#f7bfdc'), { face: { brow: '#c2608f' }, mark: 'dots' }),
    hoshi('#7e60c4', hariki('#563a96', '#8e70d2', '#f1eafe', '#faf7ff', '#bda8ea'), { face: { brow: '#563a96' } }),
  ],
  puko: [
    skin('normal', 'いつもの', 'Classic', '#4b3673'),
    skin('grape', 'ぶどう', 'Grape', '#6b3f93', puko('#6b3f93', '#9a72bf', '#4d2c6d'), { mark: 'speckle' }),
    skin('azuki', 'あずき', 'Azuki', '#7b3140', puko('#7b3140', '#a65b68', '#5a212e')),
    skin('teal', 'ふかうみ', 'Deep Sea', '#1f5f6e', puko('#1f5f6e', '#4b8f9c', '#15454f'), { mark: 'stripes' }),
    matsuri('#c9447f', puko('#c9447f', '#ef9cc0', '#8f2a58'), { mark: 'spots' }),
    goods('mikan', 'みかん', 'Mandarin', '#dc7a2c', puko('#dc7a2c', '#f6bd84', '#98501a'), { mark: 'dots' }),
    goods('wakaba', 'わかば', 'New Leaf', '#4f9a58', puko('#4f9a58', '#a2d3a0', '#2f6638'), { mark: 'check' }),
    hoshi('#35589e', puko('#35589e', '#8ba6de', '#1f3566')),
  ],
  kuroe: [
    skin('normal', 'いつもの', 'Classic', '#223c78'),
    skin('wine', 'ワイン', 'Wine', '#6d2440', kuroe('#6d2440', '#94435f', '#82324e', '#a85472')),
    skin('forest', '森', 'Forest', '#1f5a41', kuroe('#1f5a41', '#3f8263', '#2d6d51', '#4d9572')),
    skin('violet', 'すみれ', 'Violet', '#4b3a94', kuroe('#4b3a94', '#7462bd', '#5c4aa8', '#8573cc')),
    matsuri('#e6e9f4', kuroe('#e6e9f4', '#ffffff', '#c4cbe0', '#f5f7ff')),
    goods('peacock', 'くじゃく', 'Peacock', '#1b8a90', kuroe('#1b8a90', '#7cc46a', '#2f62b4', '#46b0a0'), { mark: 'dots' }),
    goods('flamingo', 'フラミンゴ', 'Flamingo', '#ec7f9e', kuroe('#ec7f9e', '#fbc4d2', '#d05a80', '#f7a8bd'), { mark: 'stripes' }),
    hoshi('#1a2148', kuroe('#1a2148', '#e8c95e', '#e8c95e', '#3c4684'), { mark: 'plain' }),
  ],
  wafuru: [
    skin('normal', 'いつもの', 'Classic', '#d9693a'),
    skin('kinako', 'きなこ', 'Kinako', '#e9c083', wafuru('#e9c083', '#c89350', '#fff8e8')),
    skin('kuro', 'くろまめ', 'Black Bean', '#4a4048', wafuru('#4a4048', '#352c36', '#f0c79a', '#8c6a70')),
    skin('oat', 'オートミール', 'Oatmeal', '#cbb9a6', wafuru('#cbb9a6', '#9d8772', '#fffaf0'), { mark: 'speckle' }),
    matsuri('#f0a21f', wafuru('#f0a21f', '#c4541f', '#fff6d8'), { mark: 'spots' }),
    goods('choco', 'チョコミント', 'Choco Mint', '#8fd6bf', wafuru('#8fd6bf', '#6b4636', '#f2fbf4', '#b98a74'), { mark: 'speckle' }),
    goods('soda', 'いちごソーダ', 'Berry Soda', '#ef8aa4', wafuru('#ef8aa4', '#c9506f', '#fff0f2', '#ffd3dc'), { mark: 'dots' }),
    hoshi('#5a70c4', wafuru('#5a70c4', '#3b4c98', '#dfe6fb', '#f2cf72')),
  ],
  myaro: [
    skin('normal', 'いつもの', 'Classic', '#8ea3bd'),
    skin('chatora', 'ちゃとら', 'Ginger Tabby', '#f0a95c', myaro('#f0a95c', '#c56f2a', '#fff6e6')),
    skin('yuki', 'ゆき', 'Snow', '#eef0f5', myaro('#eef0f5', '#cfd5e2', '#ffffff')),
    skin('mocha', 'モカ', 'Mocha', '#a98d7c', myaro('#a98d7c', '#6d5244', '#f6ebdf'), { mark: 'speckle' }),
    matsuri('#b56fc4', myaro('#b56fc4', '#7d3f8e', '#fbeefb'), { mark: 'check' }),
    goods('sesame', 'くろごま', 'Black Sesame', '#5b5a66', myaro('#5b5a66', '#3c3b47', '#e2e0e6'), { mark: 'speckle' }),
    goods('creamsoda', 'クリームソーダ', 'Cream Soda', '#93d98f', myaro('#93d98f', '#e4707c', '#fffbe8'), { mark: 'dots' }),
    hoshi('#54559c', myaro('#54559c', '#383a78', '#d9dcf6', '#ffd76e')),
  ],
};

// 頭のどこに付けるか（頭の中心が原点、+Z が正面）。top: 頭のてっぺん, clip: こめかみの上, eyes: 目の前 [間隔, 高さ, 奥行き]
const MOUNT = {
  pyoko: { top: [0, 14.6, 4], clip: [12.6, 10.6, 8.4], eyes: [9, -3.4, 17.4] },
  dogu: { top: [0, 21.8, 0], clip: [13.4, 9, 9.6], eyes: [9.4, -2.6, 17] },
  tanukeru: { top: [0, 16.8, 3], clip: [12, 13.4, 7.6], eyes: [9, -3.2, 17.6] },
  hariki: { top: [0, 17.4, 5], clip: [11.6, 14, 9], eyes: [9, -3.2, 17.4] },
  puko: { top: [0, 16, 3], clip: [12, 13.2, 7.6], eyes: [9.2, -3.4, 17.2] },
  kuroe: { top: [0, 15.4, 4], clip: [11, 11, 9], eyes: [9.2, -3, 17.2] },
  wafuru: { top: [0, 15.4, 3], clip: [12.4, 10.4, 8.6], eyes: [8.8, -3, 17.6] },
  myaro: { top: [0, 15.4, 3], clip: [12.4, 10, 9.4], eyes: [9, -3.4, 17.6] },
};

const add = ([x, y, z], [a, b, c]) => [x + a, y + b, z + c];
const both = (make) => [1, -1].flatMap(make);

// アクセサリー：頭のスロット1つ。parts は取り付け位置を受け取って部品の一覧を返す
export const ACCESSORIES = [
  { id: 'none', name: { ja: 'なし', en: 'None' }, icon: '－', parts: () => [] },
  {
    id: 'cap', name: { ja: 'キャップ', en: 'Cap' }, icon: '🧢',
    parts: ({ top }) => [
      dome('#2f7fd6', 10.4, add(top, [0, -1.6, 0]), [8, 0, 0], [1, 0.86, 1]),
      part(starGeometry(3, 1), '#ffe14d', add(top, [0, 3.4, 9.6]), [-22, 0, 0]),
      ball('#1f5fae', [8.6, 1.3, 8], add(top, [0, -1.4, 10.4]), [12, 0, 0]), ball('#ffffff', [1.7, 1.4, 1.7], add(top, [0, 7.4, -1])),
    ],
  },
  {
    id: 'ribbon', name: { ja: 'リボン', en: 'Ribbon' }, icon: '🎀',
    parts: ({ top }) => [
      ...both((k) => [cone('#ff5c8a', 6.2, 11, add(top, [k * 7, 3.4, 2]), [0, 0, k * 96], [1, 1, 0.55]), ball('#ff86a8', [2.6, 4.8, 2.6], add(top, [k * 11.6, 3.8, 2]), [0, 0, k * 8])]),
      ball('#e23a6d', [3.2, 3.4, 3], add(top, [0, 3.2, 2.6])),
    ],
  },
  {
    // 目が隠れると表情が読めないので、枠だけにする
    id: 'glasses', name: { ja: 'まるメガネ', en: 'Round Glasses' }, icon: '👓',
    parts: ({ eyes: [x, y, z] }) => [
      ...both((k) => [ring('#8a4fd0', 6.7, 1.1, [k * x, y, z], [0, k * 18, 0]), tube('#8a4fd0', 0.8, 0.8, 15, [k * (x + 9.6), y + 0.6, z - 8.6], [90, 0, k * 12], undefined, 8)]),
      pill('#8a4fd0', 0.9, 1.6, [0, y + 0.8, z + 1.4], [0, 0, 90]),
    ],
  },
  {
    id: 'star', name: { ja: '星の髪留め', en: 'Star Clip' }, icon: '⭐',
    parts: ({ clip }) => [part(starGeometry(6.8), '#ffd83d', add(clip, [0, 0, 3]), [-16, 20, -10])],
  },
  {
    id: 'crown', name: { ja: '王冠', en: 'Crown' }, icon: '👑',
    parts: ({ top }) => [
      tube('#ffc62e', 7.8, 7, 4.6, add(top, [0, 2, 0])),
      ...Array.from({ length: 6 }, (_, i) => (i * Math.PI) / 3).flatMap((a) => {
        const [x, z] = [Math.sin(a) * 6.6, Math.cos(a) * 6.6];
        return [cone('#ffc62e', 2.9, 6, add(top, [x, 6.4, z]), undefined, undefined, 8), ball(a % 2 > 1 ? '#4fc3ff' : '#ff4f64', [1.3, 1.3, 1.3], add(top, [x * 1.16, 2.2, z * 1.16]), undefined, 10)];
      }),
    ],
  },
  {
    id: 'party', name: { ja: 'とんがり帽子', en: 'Party Hat' }, icon: '🎉',
    parts: ({ top }) => [
      cone('#ff8a2b', 7.4, 19, add(top, [0, 8.4, 0]), [-6, 0, 0]), ring('#fff3c4', 6.2, 1.3, add(top, [0, 1.6, 0.4]), [84, 0, 0]), ring('#38b7a6', 3.6, 1.1, add(top, [0, 9.2, -0.4]), [84, 0, 0]),
      ball('#fff3c4', [3, 3, 3], add(top, [0, 18, -1.2])),
    ],
  },
];

const find = (list, id) => list.find((o) => o.id === id) ?? list[0];
export const skinOf = (id, look) => find(SKINS[id] ?? [skin('normal', '', '', '#fff')], look?.skin);
export const accessoryOf = (look) => find(ACCESSORIES, look?.accessory);
export const accessoryParts = (id, look) => (MOUNT[id] ? accessoryOf(look).parts(MOUNT[id]) : []);
// 落ちた小物の形（logic/trinkets.js）。付けている物がそのまま落ちる。何も付けていなければ、ポケットのハンカチ
export const HANKY = 'hanky';
export const trinketOf = (look) => (accessoryOf(look).id === 'none' ? HANKY : accessoryOf(look).id);
export const trinketParts = (id) => (id === HANKY
  ? [box('#ffffff', [17, 2.4, 17], [0, 1.4, 0], [0, 12, 0], 1), box('#7fb8ef', [17.2, 2.6, 3], [0, 1.5, 3], [0, 12, 0], 1), box('#ffffff', [12, 2.4, 12], [1, 3.6, -1], [0, 40, 0], 1)]
  : accessoryOf({ accessory: id }).parts({ top: [0, 1, 0], clip: [0, 6, -3], eyes: [8.8, 7, 0] }));
// 選べるか。owned は保存データの持ち物
export const unlocked = (id, s, owned) => !(s.season || s.shop) || owned[`skin/${id}/${s.id}`] === true;
// 保存された値がなくなった項目を指していても、既定の見た目に直す
export const cleanLook = (id, look) => ({ skin: skinOf(id, look).id, accessory: accessoryOf(look).id });

const pick = (list, rng) => list[Math.floor(rng() * list.length)];
// 半分は「いつもの」色にする。シリーズの顔を覚えてもらい、遠目でも見分けられるように
export const randomLook = (id, rng = Math.random) => ({ skin: rng() < 0.5 ? 'normal' : pick(SKINS[id], rng).id, accessory: pick(ACCESSORIES, rng).id });
