// 3D画面の上に重ねる2D表示：ゲージ、残り時間、名札、吹き出し。
import { FOULS, SPEC, STRUGGLE } from '../logic/config.js';
import { canSee } from '../logic/referee.js';
import { concealed, covered } from '../logic/terrain.js';
import { lobKind } from '../logic/sideline.js';
import { slotKind, canFoul, seizeTarget, tauntTarget } from '../logic/fouls.js';
import { holderOf } from '../logic/seize.js';
import { PAD_KEY } from './gamepad.js';
import { playHints } from './hints.js';
import { T, foulName } from './strings.js';

const FONT = "'Trebuchet MS','Hiragino Maru Gothic ProN','BIZ UDPGothic','Yu Gothic UI',Meiryo,sans-serif";
const INK = '#2b2233';

// 犯則のキー：共通犯則（左クリック・右クリック・Q）と固有（E）、あおり（F）、掴む（G）。[マウス併用, キーボードだけ]
export const KEYS = [['L', 'Z'], ['R', 'X'], ['Q']];
export const SPECIAL_KEY = ['E'];
export const TAUNT_KEY = ['F'];
export const SEIZE_KEY = ['G'];
// いま使っている操作の種類：コントローラー / タッチ / キーボードとマウス。最後に使った物に合わせて、画面の案内を変える
export const device = () => (['pad', 'touch'].find((c) => document.body.classList.contains(c)) ?? 'keys');
export const keysOf = (slot, i = 0) => (device() === 'pad' ? [PAD_KEY[slot === 'special' ? slot : `foul${i}`]] : slot === 'special' ? SPECIAL_KEY : KEYS[i]);

// ボタンの並び：共通犯則（最大3つ）と固有犯則
export const slotsOf = (me) => (me.role === 'out' ? ['lob'] : [...(me.loadout[me.role] ?? []), 'special']);

// 犯則の準備状況。ボタン（タッチ）と画面下の札（PC）で共用する
export function foulState(world, me, slot) {
  const kind = slotKind(world, me, slot);
  if (kind === 'pickup') return { kind, wait: 0, tired: false, ready: canFoul(world, me, slot) }; // 反則ではなく、待ち時間もない
  return {
    kind,
    wait: kind === 'slide2' || kind === 'hurl' || kind === 'pitch' ? 0 : (me.cooldown[slot] ?? 0) / FOULS[kind].cooldown,
    tired: me.stamina < FOULS[kind].stamina,
    ready: canFoul(world, me, slot),
  };
}

export function createHud(canvas) {
  const touch = document.body.classList.contains('touch');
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

  // 斜めに切った板。画面の道具はすべてこの形にそろえる
  const slab = (x, y, w, h, color, slant = 7) => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x + slant, y);
    c.lineTo(x + w + slant, y);
    c.lineTo(x + w - slant, y + h);
    c.lineTo(x - slant, y + h);
    c.fill();
  };

  function gauge(x, label, value, color, tick) {
    const w = 206;
    slab(x - 4, 26, w + 8, 24, INK, 6);
    slab(x, 30, w, 16, '#554a61', 4);
    if (value > 0.01) slab(x, 30, w * value, 16, color, 4);
    if (tick) slab(x + w * tick - 1, 30, 3, 16, '#fff', 4);
    text(label, x + 2, 18, 16, '#fff', 'left');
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

  // マウスの絵。押す側のボタンを塗る
  function mouse(x, y, side) {
    c.fillStyle = '#fff';
    c.beginPath();
    c.roundRect(x - 7, y - 10, 14, 20, 7);
    c.fill();
    c.fillStyle = INK;
    c.beginPath();
    c.roundRect(side === 'L' ? x - 5.5 : x + 0.5, y - 8.5, 5, 7.5, side === 'L' ? [5, 0, 0, 0] : [0, 5, 0, 0]);
    c.fill();
  }

  // あがき：動く印が明るい帯に入った瞬間を狙う
  function struggle(g) {
    const w = 340;
    const [x, y] = [W / 2 - w / 2, H * 0.34];
    block(x - 5, y - 5, w + 10, 34, INK);
    block(x, y, w, 24, '#554a61');
    const early = (STRUGGLE.deaf / STRUGGLE.time) * w;
    block(x, y, early, 24, '#3d3449');
    block(x + (g.at - g.width / 2) * w, y, g.width * w, 24, '#5fd18a');
    const now = Math.min(1, g.t / STRUGGLE.time);
    block(x + now * w - 4, y - 9, 8, 42, '#ffe14d');
    text(T.struggle, W / 2, y - 32, 30, '#ffe14d');
    text(T.struggleHow[device()], W / 2, y + 48, 16, '#fff');
  }

  // 掴まれている：連打すると早く抜けられる
  function mash(left) {
    const w = 260;
    const [x, y] = [W / 2 - w / 2, H * 0.34];
    block(x - 5, y - 5, w + 10, 26, INK);
    block(x, y, w * Math.max(0, Math.min(1, left / FOULS.seize.hold)), 16, '#ff9c5a');
    text(T.mash, W / 2, y - 30, 30, '#ffe14d');
    text(T.mashHow[device()], W / 2, y + 42, 16, '#fff');
  }

  // 画面下の技：大きなキーの札と、その下の名前だけ。待ち時間は、札が下から色づいて分かる
  const KEYCAP = 42;
  function chip(x, keys, world, me, slot, hot = false) {
    const f = foulState(world, me, slot);
    const y = H - 70;
    const color = slot === 'special' ? '#2f6fb0' : slot === 'taunt' ? '#7a45b0' : slot === 'seize' ? '#c26a1c' : '#d8343f';
    const lit = hot && f.ready;
    const k = lit ? 1.1 + Math.sin(performance.now() / 90) * 0.04 : 1; // 今が使いどき
    const size = KEYCAP * k;
    const top = y + KEYCAP - size;
    slab(x - size / 2 - 3, top - 3, size + 6, size + 6, lit ? '#ffe14d' : INK, 4);
    slab(x - size / 2, top, size, size, f.wait > 0 ? '#554a61' : color, 3);
    if (f.wait > 0) { const h = size * (1 - f.wait); slab(x - size / 2, top + size - h, size, h, color, (3 * h) / size); }
    c.globalAlpha = f.ready ? 1 : 0.7;
    if (keys.length > 1) { c.save(); c.translate(x, top + size / 2); c.scale(1.35, 1.35); mouse(0, 0, keys[0]); c.restore(); } else text(keys[0], x, top + size / 2 + 1, 23, '#fff', 'center', null);
    text(foulName(f.kind), x, H - 13, 13, f.tired ? '#ff9c8f' : lit ? '#ffe14d' : '#fff');
    c.globalAlpha = 1;
  }

  // 操作の案内：札の並びの外側、下の両隅に小さく。画面外の相手の矢印も、ここまでは下りてこない
  function hint([keys, what], x, y, align, size = 11) {
    const names = keys.map((k) => T.hintKeys[k] ?? k);
    c.font = `800 ${size}px ${FONT}`;
    const caps = names.map((n) => c.measureText(n).width + 10);
    const wide = caps.reduce((a, b) => a + b + 3, 3) + c.measureText(T.hints[what]).width;
    let at = align === 'left' ? x : align === 'right' ? x - wide : x - wide / 2;
    names.forEach((n, i) => {
      slab(at, y - size * 0.73, caps[i], size * 1.46, INK, 2);
      text(n, at + caps[i] / 2, y + 1, size, '#fff', 'center', null);
      at += caps[i] + 3;
    });
    text(T.hints[what], at + 3, y + 1, size, '#fff', 'left');
  }
  function hints(outside) {
    const { state, play } = document.body.dataset;
    if (state !== 'play') return; // 一時停止中は、その画面の案内（#hints）だけを出す
    if (touch) { // 両隅はスティックとボタンが使うので、その間に。ほかの操作の名前は、ボタン自身に出ている
      const rows = playHints(play === 'mouse' ? 'keys' : play, outside).filter(([, what]) => ['jump', 'camera', 'aim', 'pause'].includes(what));
      const size = Math.max(11, 10 / unit); // 小さい画面でも読める大きさ
      rows.forEach((r, i) => hint(r, (W - 100 / unit) / 2, H - size - (rows.length - 1 - i) * size * 1.7, 'center', size));
      return;
    }
    const rows = playHints(play === 'touch' ? 'mouse' : play, outside);
    const half = Math.ceil(rows.length / 2);
    rows.forEach((r, i) => {
      const [side, n] = i < half ? [0, half - 1 - i] : [1, rows.length - 1 - i];
      hint(r, side ? W - 14 : 14, H - 14 - n * 20, side ? 'right' : 'left');
    });
  }

  let arrows = [];
  // 画面外の相手の方向：画面の縁に矢印を出す。hot なら大きく点滅させる
  function pointer(p, b, label, color, hot = false) {
    const [l, r, t, bt] = [30, W - 30, 92, H - 92];
    if (p.front && p.x > 0 && p.x < W && p.y > 44 && p.y < H) return;
    const d = Math.hypot(b.x, b.y) || 1;
    const [dx, dy] = [b.x / d, -b.y / d];
    const [cx, cy] = [(l + r) / 2, (t + bt) / 2];
    const k = Math.min((r - l) / 2 / Math.max(1e-6, Math.abs(dx)), (bt - t) / 2 / Math.max(1e-6, Math.abs(dy)));
    let [x, y] = [cx + dx * k, cy + dy * k];
    if (arrows.some((q) => Math.hypot(q.x - x, q.y - y) < 46)) { // 重なったら縁に沿ってずらす
      if (Math.abs(x - cx) > (r - l) / 2 - 1) y += y > cy ? -48 : 48;
      else x += x > cx ? -60 : 60;
    }
    // タッチのスティックとボタンに重ならないよう、下の両端では上へ逃がす
    if (touch && (x < 170 / unit || x > W - 260 / unit)) y = Math.min(y, H - 240 / unit);
    arrows.push({ x, y });
    const size = hot ? 19 + Math.sin(performance.now() / 70) * 3 : 14;
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(dy, dx));
    c.beginPath();
    c.moveTo(size * 1.25, 0);
    c.lineTo(-size * 0.7, size);
    c.lineTo(-size * 0.3, 0);
    c.lineTo(-size * 0.7, -size);
    c.closePath();
    c.fillStyle = color;
    c.strokeStyle = '#fff';
    c.lineWidth = 3;
    c.lineJoin = 'round';
    c.stroke();
    c.fill();
    c.restore();
    const wide = 24 + label.length * 5;
    pill(Math.max(wide, Math.min(W - wide, x - dx * (size + wide * 0.8))), y - dy * (size + 16), label, color);
  }

  return {
    resize(w, h, dpr) {
      unit = Math.max(0.62, Math.min(1.6, Math.min(w / 960, h / 540)));
      ratio = dpr;
      W = w / unit;
      H = h / unit;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    },
    // 集中線：画面の外から at（0〜1の座標）へ向かう、とがった線。k: 強さ 0〜1
    rays(k, at, time) {
      const [x, y] = [at.x * W, at.y * H];
      const far = Math.hypot(W, H);
      const step = Math.floor(time * 12); // コマ送りのように、ときどき形を変える
      const rough = (i) => { const v = Math.sin(i * 127.1 + step * 31.7) * 43758.5; return v - Math.floor(v); };
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * Math.PI * 2 + rough(i) * 0.07;
        const near = 1.25 - k * (0.3 + rough(i + 99) * 0.2); // 中心から線の先までの距離（楕円）
        const wide = 0.008 + rough(i + 7) * 0.02;
        c.fillStyle = i % 5 ? INK : '#d8343f';
        c.beginPath();
        c.moveTo(x + Math.cos(a) * near * W * 0.5, y + Math.sin(a) * near * H * 0.62);
        c.lineTo(x + Math.cos(a - wide) * far, y + Math.sin(a - wide) * far);
        c.lineTo(x + Math.cos(a + wide) * far, y + Math.sin(a + wide) * far);
        c.fill();
      }
    },
    clear() {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.setTransform(unit * ratio, 0, 0, unit * ratio, 0, 0);
    },
    // project(id, height) は、そのキャラの頭上の画面位置（0〜1）を返す
    draw(world, project, bearing, { floats, bubbles, banner }) {
      const at = (id, h) => { const p = project(id, h); return { x: p.x * W, y: p.y * H, front: p.front }; };
      const me = world.actors.find((a) => a.isPlayer);
      for (const a of world.actors) {
        if (a.role === 'out') continue;
        const p = at(a.id, 76);
        if (!p.front) continue;
        if (a.role === 'oni' && !a.isPlayer) pill(p.x, p.y - 8, T.it, '#e02f3c');
        if (a.infamy > 0 && !a.isPlayer) {
          const f = at(a.id, 0);
          block(f.x - 17, f.y + 12, 34, 6, INK);
          block(f.x - 16, f.y + 13, 32 * (a.infamy / SPEC.infamyMax), 4, a.infamy >= SPEC.markAt ? '#ff5a45' : '#ffc93d');
        }
        if (world.referee.markedId === a.id) text('!', p.x + 30, p.y + 14, 28, '#ff5a45', 'center', '#fff');
      }
      for (const f of floats) {
        const p = at(f.id, 86);
        if (!p.front) continue;
        c.globalAlpha = Math.min(1, (1 - f.age / f.life) * 2);
        text(f.str, p.x, p.y - 14 - f.age * 26 - (f.lift ?? 0), 19, f.color);
      }
      c.globalAlpha = 1;
      for (const [id, b] of bubbles) {
        const p = at(id, 80);
        if (!p.front) continue;
        bubble(p.x, Math.max(64, p.y - 30), b.text);
      }

      // 画面の外にいる鬼（自分が鬼なら一番近い逃走者）とホー先生の方向
      const watched = canSee(world, me);
      arrows = [];
      pointer(at('hoo', 40), bearing('hoo'), T.hoo, watched ? '#c98a00' : '#2f6b4f', watched);
      if (me.role === 'oni') {
        const near = world.actors.filter((a) => a.role === 'runner' && !concealed(a)).map((a) => [bearing(a.id).far, a]).sort((p, q) => p[0] - q[0])[0]?.[1];
        if (near) pointer(at(near.id, 40), bearing(near.id), T.names[near.id], '#4d5f8f');
      } else {
        const oni = world.actors.find((a) => a.role === 'oni');
        pointer(at(oni.id, 40), bearing(oni.id), T.it, '#e02f3c', bearing(oni.id).far < 170);
      }

      gauge(20, T.stamina, me.stamina / SPEC.staminaMax, me.exhausted ? '#9a93a5' : '#5fd18a');
      gauge(W - 226, T.infamy, me.infamy / SPEC.infamyMax, me.infamy >= SPEC.markAt ? '#ff5a45' : '#ffc93d', SPEC.markAt / SPEC.infamyMax);
      const sec = Math.ceil(world.timeLeft);
      const hurry = sec <= 10 && world.phase === 'play';
      c.save();
      c.translate(W / 2, 30);
      c.rotate(-0.035);
      if (hurry) c.scale(1.08 + Math.sin(performance.now() / 80) * 0.05, 1.08 + Math.sin(performance.now() / 80) * 0.05);
      slab(-46, -25, 92, 50, hurry ? '#d8343f' : INK, 6);
      text(String(sec), 0, 2, 42, '#fff', 'center', null);
      c.restore();
      const count = world.mode === 'oni' ? `　${T.caughtOf(world.actors.filter((a) => a.role === 'out').length, world.actors.length - 1)}` : '';
      text(T.round(world.round ?? 1, world.rounds ?? SPEC.rounds) + count, W / 2, 70, 15, '#fff');
      const solo = (keys) => (document.body.dataset.play === 'keys' ? keys.slice(-1) : keys); // マウスを使っていなければ、クリックの絵ではなくキーの名前
      if (me.role === 'out') {
        if (!touch) chip(W / 2, solo(keysOf('lob')), world, me, 'lob');
        text(`${T.lobs[lobKind(me)]}　${T.lobsLeft(me.lobs)}`, W / 2, H - 92, 18, me.lobs ? '#ffe9a8' : '#b9b2c2');
        if (!touch) text(T.sideHow[device()], W / 2, H - 116, 14, '#fff');
      } else if (!touch) {
        const slots = slotsOf(me);
        const pad = device() === 'pad';
        const gap = Math.min(126, (W - 40) / (slots.length + 2));
        const left = W / 2 - ((slots.length + 1) * gap) / 2;
        slots.forEach((slot, i) => chip(left + i * gap, solo(keysOf(slot, i)), world, me, slot));
        chip(left + slots.length * gap, pad ? [PAD_KEY.taunt] : TAUNT_KEY, world, me, 'taunt', tauntTarget(world, me) !== null); // 相手に届く距離なら光る
        chip(left + (slots.length + 1) * gap, pad ? [PAD_KEY.seize] : SEIZE_KEY, world, me, 'seize', me.seizing !== null || me.holding !== null || slotKind(world, me, 'seize') === 'pickup' || seizeTarget(world, me) !== null);
      }
      hints(me.role === 'out');
      const marked = world.referee.markedId === me.id;
      if (marked || watched) {
        text(marked ? `⚠ ${T.marked}` : T.watched, W - 14, 66, 18, marked ? '#ff8b78' : '#ffe14d', 'right');
      }
      if (me.zone === 'sandbox' && me.role !== 'oni') text(T.sandPower, W / 2, H - 92, 18, '#ffe9a8');
      if (covered(me)) text(concealed(me) ? T.hidden : T.rustling, W / 2, H - 92, 18, concealed(me) ? '#b8f5c0' : '#ffc93d');
      if (world.grab?.preyId === me.id && world.phase === 'play') struggle(world.grab);
      const holder = me.lock?.kind === 'seized' && holderOf(world, me);
      if (holder && world.phase === 'play') mash(holder.seizing.left);
      if (world.phase === 'countdown') {
        const oni = world.actors.find((a) => a.role === 'oni');
        text(oni.isPlayer ? T.oni : T.itIs(T.names[oni.id]), W / 2, H * 0.27, 30, '#fff');
        text(String(Math.ceil(world.countdown)), W / 2, H * 0.27 + 54, 66, '#ffe14d');
      } else if (banner?.left > 0 && world.grab?.preyId !== me.id) text(banner.str, W / 2, 106, 40, '#ffe14d');
    },
  };
}
