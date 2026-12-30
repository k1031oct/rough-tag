// マウス・キーボード・タッチ・コントローラーを、ロジックが受け取る { x, y, dash, jump, press, emote } と、押された犯則ボタン act にまとめる。
// カメラの回転（マウスの移動、C / V、画面の空いた所をなぞる）は、移動とは別に look で渡す。
export const KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'dash', ShiftRight: 'dash', Space: 'jump', KeyQ: 'foul2', KeyE: 'special', KeyF: 'taunt', KeyG: 'seize', KeyR: 'emote',
  Enter: 'skip', // 場外で、残り時間を見ずに次へ進む
  // マウスを使わないとき（右手は矢印キー）
  KeyZ: 'foul0', KeyX: 'foul1', KeyC: 'lookL', KeyV: 'lookR',
};
const BUTTONS = { 0: 'foul0', 1: 'seize', 2: 'foul1' }; // マウスの左・ホイール・右

const TAP = 200; // タッチのダッシュボタンをこの時間（ミリ秒）より早く離すと、ジャンプになる
const LOOK_SPEED = 2.4; // C / V で回る速さ（毎秒ラジアン）
const LOOK_TILT = 1.5; // 右スティックで上下に見回す速さ（毎秒ラジアン）
const LOOK_MOUSE = 0.0026; // マウスを1画素動かして回る角度（ラジアン）
const LOOK_DRAG = 4.5; // 画面の幅いっぱいになぞって回る角度（ラジアン）

// せっていの「カメラの感度」（1〜5段階）の倍率。3がふつう。左右にも上下にも、どの操作にも同じだけ掛ける
export const SENSE = [0.4, 0.7, 1, 1.5, 2.2];

// onRelease: 遊んでいる最中に、利用者がマウスの固定を解いた（Esc）
export function createInput(touchRoot, view, onRelease = () => {}) {
  const held = new Set();
  const pressed = new Set();
  const stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 };
  const drag = { id: null, x: 0, y: 0, side: 0, up: 0 }; // side・up: まだ渡していない、右と上への角度
  const pad = { x: 0, y: 0, turn: 0, tilt: 0, dash: false }; // コントローラーの、いまの状態（main.js が毎コマ渡す）
  let enabled = false;

  function down(k) {
    pressed.add(k);
    held.add(k);
  }
  const up = (k) => held.delete(k);

  addEventListener('keydown', (e) => {
    const k = KEYS[e.code];
    if (!k || !enabled || e.ctrlKey || e.metaKey) return; // Ctrl+R などはブラウザに任せる
    e.preventDefault();
    if (!e.repeat) down(k);
  });
  addEventListener('keyup', (e) => up(KEYS[e.code]));

  // マウス：動かすとカメラが回り、クリックで犯則。画面の端で止まらないよう、使えるときはカーソルを固定する。
  // 固定できない環境（埋め込み枠など）でも、クリックと移動はそのまま働く
  const locked = () => document.pointerLockElement === view;
  function lock() {
    if (locked() || !matchMedia('(pointer: fine)').matches) return;
    try {
      view.requestPointerLock?.()?.catch?.(() => {});
    } catch { /* 固定なしで続ける */ }
  }
  view.addEventListener('mousedown', (e) => {
    if (!enabled || e.sourceCapabilities?.firesTouchEvents) return;
    e.preventDefault();
    if (BUTTONS[e.button]) down(BUTTONS[e.button]);
    lock();
  });
  addEventListener('mouseup', (e) => up(BUTTONS[e.button]));
  addEventListener('mousemove', (e) => {
    if (!enabled || e.sourceCapabilities?.firesTouchEvents) return;
    drag.side += e.movementX * LOOK_MOUSE;
    drag.up -= e.movementY * LOOK_MOUSE;
  });
  view.addEventListener('contextmenu', (e) => e.preventDefault());
  let wasLocked = false;
  document.addEventListener('pointerlockchange', () => {
    if (wasLocked && !locked() && enabled) onRelease();
    wasLocked = locked();
    if (wasLocked && !enabled) document.exitPointerLock(); // 固定が間に合わず、先に画面が変わっていた
  });

  const zone = touchRoot.querySelector('.stick-zone');
  const base = touchRoot.querySelector('.stick');
  const knob = touchRoot.querySelector('.knob');
  const REACH = 44;
  const drawKnob = () => { knob.style.transform = `translate(${stick.x * REACH}px, ${stick.y * REACH}px)`; };
  zone.addEventListener('pointerdown', (e) => {
    if (stick.id !== null) return;
    stick.id = e.pointerId;
    zone.setPointerCapture(e.pointerId);
    stick.ox = e.clientX;
    stick.oy = e.clientY;
    const r = zone.getBoundingClientRect();
    base.style.left = `${e.clientX - r.left}px`;
    base.style.top = `${e.clientY - r.top}px`;
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stick.id) return;
    const dx = (e.clientX - stick.ox) / REACH;
    const dy = (e.clientY - stick.oy) / REACH;
    const l = Math.max(1, Math.hypot(dx, dy));
    stick.x = dx / l;
    stick.y = dy / l;
    drawKnob();
  });
  const endStick = (e) => {
    if (e && e.pointerId !== stick.id) return;
    stick.id = null;
    stick.x = stick.y = 0;
    base.style.left = base.style.top = '';
    drawKnob();
  };
  zone.addEventListener('pointerup', endStick);
  zone.addEventListener('pointercancel', endStick);

  // タッチ：右へなぞると右、上へなぞると上を向く
  view.addEventListener('pointerdown', (e) => {
    if (!enabled || drag.id !== null || e.pointerType === 'mouse') return;
    drag.id = e.pointerId;
    drag.x = e.clientX;
    drag.y = e.clientY;
    view.setPointerCapture(e.pointerId);
  });
  view.addEventListener('pointermove', (e) => {
    if (e.pointerId !== drag.id) return;
    drag.side += ((e.clientX - drag.x) / innerWidth) * LOOK_DRAG;
    drag.up -= ((e.clientY - drag.y) / innerWidth) * LOOK_DRAG; // 横と同じ割合で回す
    drag.x = e.clientX;
    drag.y = e.clientY;
  });
  const endDrag = (e) => { if (e.pointerId === drag.id) drag.id = null; };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) view.addEventListener(t, endDrag);

  for (const b of touchRoot.querySelectorAll('[data-act]')) {
    const act = b.dataset.act;
    let downAt = 0;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      downAt = performance.now();
      down(act);
    });
    // タッチのジャンプは、ダッシュのボタンのちょん押し。指を離した分は、あがきの操作（press）には数えない
    b.addEventListener('pointerup', () => {
      if (act === 'dash' && held.has(act) && performance.now() - downAt < TAP) pressed.add('hop');
      up(act);
    });
    b.addEventListener('pointercancel', () => held.delete(act));
  }
  touchRoot.addEventListener('contextmenu', (e) => e.preventDefault());

  function clear() {
    held.clear();
    pressed.clear();
    drag.id = null;
    drag.side = drag.up = 0;
    Object.assign(pad, { x: 0, y: 0, turn: 0, tilt: 0, dash: false });
    endStick();
  }
  const ACTS = ['special', 'foul0', 'foul1', 'foul2', 'seize', 'taunt'];
  return {
    enable(on) {
      enabled = on;
      clear();
      if (on) lock();
      else if (locked()) document.exitPointerLock();
    },
    // コントローラーの1コマ分。acts: 押された瞬間の操作名、dash: ダッシュのボタンが押されているか
    pad({ move, turn, dash }, acts) {
      if (!enabled) return;
      for (const k of acts) pressed.add(k);
      Object.assign(pad, move, { turn: turn.x, tilt: -turn.y, dash: dash && (pad.dash || acts.includes('dash')) }); // キーと同じで、遊び始めてから押した分だけ効く
    },
    // この1コマで回す角度。side: 正の値で右 / up: 正の値で上。sense: 感度の倍率
    look(dt, sense = 1) {
      const keys = (held.has('lookR') ? 1 : 0) - (held.has('lookL') ? 1 : 0);
      const side = Math.max(-1, Math.min(1, keys + pad.turn)) * LOOK_SPEED * dt + drag.side;
      const up = pad.tilt * LOOK_TILT * dt + drag.up;
      drag.side = drag.up = 0;
      return { side: side * sense, up: up * sense };
    },
    // 1ステップ分の入力。押した瞬間の操作は1度だけ渡す。
    read() {
      let x = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
      let y = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
      if (Math.hypot(stick.x, stick.y) > 0.25) ({ x, y } = stick);
      else if (!x && !y) ({ x, y } = pad);
      const act = ACTS.find((k) => pressed.has(k)) ?? null;
      const out = {
        x, y, act, dash: held.has('dash') || pad.dash, jump: pressed.has('jump') || pressed.has('hop'), emote: pressed.has('emote'), skip: pressed.has('skip'),
        press: act !== null || pressed.has('dash') || pressed.has('jump'),
      };
      pressed.clear();
      return out;
    },
  };
}
