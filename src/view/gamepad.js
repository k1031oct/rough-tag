// コントローラー（Gamepad API の標準配置。Xbox系の並びが基準）を毎コマ読み、押された瞬間・傾き・メニューの向きにまとめる。
// 画面にもロジックにも触らない。遊んでいる間の操作は input.js に、メニューの操作は main.js に渡す。
export const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

// 遊んでいる間の割り当て。値は input.js の操作名（VIEW は、場外では「次へ」になる）
export const PLAY = {
  [PAD.A]: ['jump'], [PAD.B]: ['foul1'], [PAD.X]: ['foul0'], [PAD.Y]: ['foul2'],
  [PAD.LB]: ['taunt'], [PAD.RB]: ['special'], [PAD.LT]: ['dash'], [PAD.RT]: ['seize'],
  [PAD.VIEW]: ['emote', 'skip'],
};
// メニューだけの割り当て。遊んでいる間の PLAY とは、画面（main.js の state）で使い分ける。
// page: ショップ・シーズン・カスタマイズの間を移る（キャラ選びの間だけは、隣のキャラへ移る） / part: いまの画面の中の分類を移る。数は進む向き
export const FLIP = { [PAD.LB]: ['page', -1], [PAD.RB]: ['page', 1], [PAD.LT]: ['part', -1], [PAD.RT]: ['part', 1] };
// 並びの中の隣。端まで行くと反対の端へ回る。いまの位置が並びにないときは、進む向きの端から始める
export const beside = (list, now, by) => {
  const i = list.indexOf(now);
  return i < 0 ? list.at(by > 0 ? 0 : -1) : list[(i + by + list.length) % list.length];
};
// 画面の札に出すボタンの名前
export const PAD_KEY = { foul0: 'X', foul1: 'B', foul2: 'Y', special: 'RB', taunt: 'LB', seize: 'RT', lob: 'X' };

const DEAD = 0.25; // これより小さい傾きは、触れていないとみなす（タッチのスティックと同じ）
const FULL = 0.9; // これ以上倒せば、いっぱいに倒したのと同じ（端まで届かない個体でも、キーボードと同じ速さになる）
const TRIGGER = 0.4; // LT・RT を押したとみなす深さ
const TILT = 0.5; // メニューで、向きを入れたとみなす傾き
const REPEAT = [0.4, 0.14]; // 倒し続けたとき、2つ目へ動くまでと、その後の間隔（秒）
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

const num = (v) => (Number.isFinite(v) ? v : 0);
const pressed = (b) => Boolean(b && (b.pressed || b.value > TRIGGER));

function stick(x, y) {
  [x, y] = [num(x), num(y)];
  const l = Math.hypot(x, y);
  if (l < DEAD) return { x: 0, y: 0 };
  const k = l >= FULL ? 1 / l : 1;
  return { x: x * k, y: y * k };
}
// カメラは、遊びの外側を0として、なめらかに立ち上げる
const axis = (v) => Math.sign(num(v)) * Math.min(1, Math.max(0, Math.abs(num(v)) - DEAD) / (FULL - DEAD));
const stronger = (a, b) => (Math.hypot(b.x, b.y) > Math.hypot(a.x, a.y) ? b : a);

// 使えない環境（未対応のブラウザ、埋め込み枠での禁止）では、つながっていないのと同じに扱う
function browserPads() {
  try {
    return navigator.getGamepads?.() ?? [];
  } catch {
    return [];
  }
}

export function createPad(read = browserPads) {
  let known = new Map(); // つながっているコントローラーの、1コマ前に押されていたボタン
  let way = null; // メニューで倒している向き
  let wait = 0;
  let settled = true;

  return {
    // 画面が変わったら、一度離すまでメニューの向きを受け付けない（走ったまま止めても、選択が勝手に動かない）
    settle() {
      settled = false;
      way = null;
    },
    // awake が false の間（ほかのウィンドウを使っている間）は、状態だけ追って何も伝えない
    poll(dt, awake = true) {
      const now = new Map();
      const hits = new Set();
      let move = { x: 0, y: 0 };
      let turn = { x: 0, y: 0 };
      let dash = false;
      for (const p of read()) {
        if (!p || p.connected === false || p.mapping !== 'standard') continue;
        const held = new Set([...(p.buttons ?? [])].flatMap((b, i) => (pressed(b) ? [i] : [])));
        const key = `${p.index}/${p.id}`;
        const was = known.get(key) ?? held; // つながった時に押されていた分は、操作に数えない
        for (const i of held) if (!was.has(i)) hits.add(i);
        now.set(key, held);
        const has = (i) => (held.has(i) ? 1 : 0);
        const cross = { x: has(PAD.RIGHT) - has(PAD.LEFT), y: has(PAD.DOWN) - has(PAD.UP) };
        move = stronger(move, stronger(stick(p.axes?.[0], p.axes?.[1]), stick(cross.x, cross.y)));
        turn = stronger(turn, { x: axis(p.axes?.[2]), y: axis(p.axes?.[3]) });
        dash ||= held.has(PAD.LT);
      }
      const lost = [...known.keys()].some((k) => !now.has(k));
      known = now;
      if (!awake) {
        this.settle();
        return { hits: new Set(), move: { x: 0, y: 0 }, turn: { x: 0, y: 0 }, dash: false, dir: null, lost, used: false };
      }

      // メニューの向き。斜めでふらつかないよう、いまの向きが入っている間は変えない
      const on = (d) => d[0] * move.x + d[1] * move.y > TILT;
      const next = way && on(DIRS[way]) ? way : Object.keys(DIRS).filter((k) => on(DIRS[k])).sort((a, b) => Math.abs(DIRS[b][0] * move.x + DIRS[b][1] * move.y) - Math.abs(DIRS[a][0] * move.x + DIRS[a][1] * move.y))[0] ?? null;
      let dir = null;
      if (!settled) settled = next === null;
      else if (next !== way) {
        way = next;
        wait = REPEAT[0];
        dir = way && DIRS[way];
      } else if (way && (wait -= dt) <= 0) {
        wait = REPEAT[1];
        dir = DIRS[way];
      }
      // used: いま使っているか。古いスティックのわずかなずれでは、使っているとみなさない
      return { hits, move, turn, dash, dir, lost, used: hits.size > 0 || Math.max(Math.hypot(move.x, move.y), Math.abs(turn.x), Math.abs(turn.y)) > TILT };
    },
  };
}
