// キーボードとタッチを、ロジックが受け取る { x, y, dash } と、押された犯則ボタン act にまとめる。
// カメラの回転（Q / E、画面の空いた所のドラッグ）は、移動とは別に look で渡す。
const KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'dash', ShiftRight: 'dash', KeyQ: 'lookL', KeyE: 'lookR',
  KeyJ: 'foul0', KeyK: 'foul1', KeyL: 'foul2', KeyU: 'special',
};

const LOOK_SPEED = 2.4; // Q / E で回る速さ（毎秒ラジアン）
const LOOK_DRAG = 4.5; // 画面の幅いっぱいのドラッグで回る角度（ラジアン）

export function createInput(touchRoot, view) {
  const held = new Set();
  const pressed = new Set();
  const stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 };
  const drag = { id: null, x: 0, angle: 0 };
  let enabled = false;

  addEventListener('keydown', (e) => {
    const k = KEYS[e.code];
    if (!k || !enabled) return;
    e.preventDefault();
    if (!e.repeat) pressed.add(k);
    held.add(k);
  });
  addEventListener('keyup', (e) => held.delete(KEYS[e.code]));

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

  // 右へなぞると右を向く。マウスとタッチで共通
  view.addEventListener('pointerdown', (e) => {
    if (!enabled || drag.id !== null) return;
    drag.id = e.pointerId;
    drag.x = e.clientX;
    view.setPointerCapture(e.pointerId);
  });
  view.addEventListener('pointermove', (e) => {
    if (e.pointerId !== drag.id) return;
    drag.angle += ((e.clientX - drag.x) / innerWidth) * LOOK_DRAG;
    drag.x = e.clientX;
  });
  const endDrag = (e) => { if (e.pointerId === drag.id) drag.id = null; };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) view.addEventListener(t, endDrag);

  for (const b of touchRoot.querySelectorAll('[data-act]')) {
    const act = b.dataset.act;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      held.add(act);
      pressed.add(act);
    });
    for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => held.delete(act));
  }
  touchRoot.addEventListener('contextmenu', (e) => e.preventDefault());

  function clear() {
    held.clear();
    pressed.clear();
    drag.id = null;
    drag.angle = 0;
    endStick();
  }
  return {
    enable(on) { enabled = on; clear(); },
    // この1コマで回す角度（正の値で右を向く）
    look(dt) {
      const keys = (held.has('lookR') ? 1 : 0) - (held.has('lookL') ? 1 : 0);
      const angle = keys * LOOK_SPEED * dt + drag.angle;
      drag.angle = 0;
      return angle;
    },
    // 1ステップ分の入力。押した瞬間の操作は1度だけ渡す。
    read() {
      let x = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
      let y = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
      if (Math.hypot(stick.x, stick.y) > 0.25) ({ x, y } = stick);
      const out = { x, y, dash: held.has('dash'), act: ['special', 'foul0', 'foul1', 'foul2'].find((k) => pressed.has(k)) ?? null };
      pressed.clear();
      return out;
    },
  };
}
