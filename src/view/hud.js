// 3D画面の上に重ねる2D表示：ゲージ、残り時間、名札、吹き出し、画面外の矢印。
import { SPEC } from '../logic/config.js';
import { canSee } from '../logic/referee.js';
import { LANG, T } from './strings.js';

const FONT = "'Trebuchet MS','Hiragino Maru Gothic ProN','BIZ UDPGothic','Yu Gothic UI',Meiryo,sans-serif";
const INK = '#2b2233';

export function createHud(canvas) {
  const c = canvas.getContext('2d');
  let unit = 1; // 表示の倍率
  let W = 960;
  let H = 540;
  let ratio = 1;

  const text = (str, x, y, size, color, align = 'center', edge = INK) => {
    c.font = `800 ${size}px ${FONT}`;
    c.textAlign = align;
    c.textBaseline = 'middle';
    if (edge) {
      c.lineJoin = 'round';
      c.lineWidth = Math.max(3, size / 4.5);
      c.strokeStyle = edge;
      c.strokeText(str, x, y);
    }
    c.fillStyle = color;
    c.fillText(str, x, y);
  };
  const block = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); };

  function gauge(x, label, value, color, tick) {
    text(label, x, 22, 13, '#fff', 'left');
    const gx = x + (LANG === 'ja' ? 66 : 78);
    const w = 150;
    block(gx - 2, 13, w + 4, 18, INK);
    block(gx, 15, w, 14, '#554a61');
    block(gx, 15, w * value, 14, color);
    if (tick) block(gx + w * tick - 1, 15, 2, 14, '#fff');
  }

  function bubble(x, y, str) {
    c.font = `700 14px ${FONT}`;
    const w = c.measureText(str).width + 20;
    const cx = Math.max(w / 2 + 6, Math.min(W - w / 2 - 6, x));
    c.fillStyle = '#fff';
    c.strokeStyle = INK;
    c.lineWidth = 2.5;
    c.beginPath();
    c.roundRect(cx - w / 2, y - 14, w, 28, 10);
    c.stroke();
    c.fill();
    text(str, cx, y + 1, 14, INK, 'center', null);
  }

  function pill(x, y, str, color) {
    c.font = `800 13px ${FONT}`;
    const w = c.measureText(str).width + 14;
    c.fillStyle = color;
    c.strokeStyle = '#fff';
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(x - w / 2, y - 10, w, 20, 7);
    c.fill();
    c.stroke();
    text(str, x, y + 1, 13, '#fff', 'center', null);
  }

  // 画面外にいる相手の方向
  function pointer(p, label, color) {
    const x = Math.max(34, Math.min(W - 34, p.x));
    const y = Math.max(96, Math.min(H - 30, p.y));
    if (Math.abs(x - p.x) < 20 && Math.abs(y - p.y) < 40) return;
    pill(x, y, p.x < x ? `◀ ${label}` : p.x > x ? `${label} ▶` : label, color);
  }

  return {
    barRatio: () => 44 / H,
    resize(w, h, dpr) {
      unit = Math.max(0.62, Math.min(1.6, Math.min(w / 960, h / 540)));
      ratio = dpr;
      W = w / unit;
      H = h / unit;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    },
    clear() {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.setTransform(unit * ratio, 0, 0, unit * ratio, 0, 0);
    },
    // project(id, height) は、そのキャラの頭上の画面位置（0〜1）を返す
    draw(world, project, { floats, bubbles, banner }) {
      const at = (id, h) => { const p = project(id, h); return { x: p.x * W, y: p.y * H }; };
      for (const a of world.actors) {
        const p = at(a.id, 84);
        if (a.role === 'oni') {
          pill(p.x, p.y - 8, T.it, '#e02f3c');
          pointer(p, T.it, '#e02f3c');
        } else if (a.isPlayer) {
          text(T.you, p.x, p.y - 14, 14, '#fff');
          text('▼', p.x, p.y, 13, '#fff');
        }
        if (a.infamy > 0 && !a.isPlayer) {
          const f = at(a.id, 0);
          block(f.x - 17, f.y + 12, 34, 6, INK);
          block(f.x - 16, f.y + 13, 32 * (a.infamy / SPEC.infamyMax), 4, a.infamy >= SPEC.markAt ? '#ff5a45' : '#ffc93d');
        }
        if (world.referee.markedId === a.id) text('!', p.x + 30, p.y + 14, 28, '#ff5a45', 'center', '#fff');
      }
      pointer(at('hoo', 60), T.hoo, '#2f6b4f');
      for (const f of floats) {
        const p = at(f.id, 94);
        c.globalAlpha = Math.min(1, (1 - f.age / f.life) * 2);
        text(f.str, p.x, p.y - 14 - f.age * 26 - (f.lift ?? 0), 19, f.color);
      }
      c.globalAlpha = 1;
      for (const [id, b] of bubbles) {
        const p = at(id, 88);
        bubble(p.x, Math.max(64, p.y - 30), b.text);
      }

      const me = world.actors.find((a) => a.isPlayer);
      block(0, 0, W, 44, 'rgba(43,34,51,0.82)');
      gauge(14, T.stamina, me.stamina / SPEC.staminaMax, me.exhausted ? '#9a93a5' : '#5fd18a');
      gauge(W - 164 - (LANG === 'ja' ? 66 : 78), T.infamy, me.infamy / SPEC.infamyMax, me.infamy >= SPEC.markAt ? '#ff5a45' : '#ffc93d', SPEC.markAt / SPEC.infamyMax);
      const sec = Math.ceil(world.timeLeft);
      text(String(sec), W / 2, 23, 30, sec <= 10 && world.phase === 'play' ? '#ff7b6b' : '#fff');
      const marked = world.referee.markedId === me.id;
      if (marked || canSee(world, me)) {
        const wide = W > 860;
        text(marked ? `⚠ ${T.marked}` : T.watched, wide ? W - 262 : W - 14, wide ? 23 : 62, 15, marked ? '#ff8b78' : '#ffe14d', 'right');
      }
      if (world.phase === 'countdown') {
        const oni = world.actors.find((a) => a.role === 'oni');
        text(T.itIs(T.names[oni.id]), W / 2, H * 0.53, 30, '#fff');
        text(String(Math.ceil(world.countdown)), W / 2, H * 0.53 + 58, 72, '#ffe14d');
      } else if (banner?.left > 0) text(banner.str, W / 2, 92, 34, '#ffe14d');
    },
  };
}
