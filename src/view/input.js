// キーボードとタッチを、ロジックが受け取る { x, y, dash } と、押された犯則ボタン act にまとめる。
const KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'dash', ShiftRight: 'dash', 
  KeyJ: 'foul0', KeyK: 'foul1', KeyL: 'foul2', KeyU: 'special',
};

export function createInput(touchRoot) {
  const held = new Set();
  const pressed = new Set();
  const stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 };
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
    endStick();
  }
  return {
    enable(on) { enabled = on; clear(); },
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
