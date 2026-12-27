// ワールドの状態を読んで Canvas に描く。ロジックの状態は変更しない。
import { REFEREE, SPEC } from '../logic/config.js';
import { segRect } from '../logic/geometry.js';
import { canSee } from '../logic/referee.js';
import { buildGround, drawObstacle } from './scenery.js';
import { SPRITE, sprite } from './sprites.js';
import { SFX } from './audio.js';
import { LANG, T } from './strings.js';

export const VIEW = { w: 960, h: 540 };
const FONT = "'Trebuchet MS','Hiragino Maru Gothic ProN','BIZ UDPGothic','Yu Gothic UI',Meiryo,sans-serif";

export function createRenderer(canvas) {
  const c = canvas.getContext('2d');
  let ground = null;
  let scale = 1;
  let clock = 0;
  let fx = []; // { kind, x, y, vx, vy, age, life, ... }
  let bubbles = new Map(); // 話者id → { text, left }
  let banner = null;

  function resize() {
    const box = canvas.parentElement.getBoundingClientRect();
    const fit = Math.min(box.width / VIEW.w, box.height / VIEW.h);
    canvas.style.width = `${VIEW.w * fit}px`;
    canvas.style.height = `${VIEW.h * fit}px`;
    scale = Math.max(0.5, Math.min(3, fit * (window.devicePixelRatio || 1)));
    canvas.width = Math.round(VIEW.w * scale);
    canvas.height = Math.round(VIEW.h * scale);
    ground = null;
  }

  const text = (str, x, y, size, color, align = 'center', edge = '#2b2233') => {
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

  const dust = (x, y, n = 7) => {
    for (let i = 0; i < n; i++) fx.push({ kind: 'dust', x, y, vx: (Math.random() - 0.5) * 90, vy: -Math.random() * 40, age: 0, life: 0.5, r: 4 + Math.random() * 6 });
  };
  const float = (str, a, color) => fx.push({ kind: 'text', str, color, x: a.x, y: a.y - 74, vx: 0, vy: -26, age: 0, life: 1.3 });

  // ロジックで起きたことを演出と音に変える
  function react(world) {
    const by = (id) => world.actors.find((a) => a.id === id);
    for (const e of world.events) {
      const a = by(e.id);
      if (e.type === 'start') { SFX.start(); banner = { str: T.go, left: 0.9 }; }
      if (e.type === 'foul') { SFX[e.kind](); if (e.kind === 'slide') dust(a.x, a.y); }
      if (e.type === 'hit') {
        const t = by(e.targetId);
        SFX.hit();
        fx.push({ kind: 'burst', x: t.x, y: t.y - 30, vx: 0, vy: 0, age: 0, life: 0.3 });
        dust(t.x, t.y, 5);
        if (Math.random() < 0.35 && !a.isPlayer) bubbles.set(a.id, { text: T.lines[a.id], left: 1.6 });
      }
      if (e.type === 'unseen' && a.isPlayer) float(T.unseen, a, '#b8f5c0');
      if (e.type === 'crash') { SFX.crash(); dust(a.x, a.y, 10); }
      if (e.type === 'witness') { SFX.witness(); float(T.seen(e.amount), a, '#ffd84d'); }
      if (e.type === 'mark' || e.type === 'penalty') bubbles.set('hoo', { text: T.saw, left: 1.8 });
      if (e.type === 'penalty') { SFX.penalty(); float(T.penalty, { x: a.x, y: a.y - 22 }, '#ff7b6b'); }
      if (e.type === 'tag') {
        SFX.tag();
        fx.push({ kind: 'burst', x: a.x, y: a.y - 30, vx: 0, vy: 0, age: 0, life: 0.3 });
        if (!a.isPlayer) banner = { str: T.itIs(T.names[a.id]), left: 1.3 };
      }
      if (e.type === 'over') SFX[e.outcome === 'escaped' ? 'win' : 'lose']();
    }
  }

  function drawCone(world) {
    const h = world.referee;
    const at = (ang) => {
      const p = { x: h.x + Math.cos(ang) * REFEREE.viewRange, y: h.y + Math.sin(ang) * REFEREE.viewRange };
      let t = 1;
      for (const o of world.stage.obstacles) if (o.tall) t = Math.min(t, segRect(h, p, o) ?? 1);
      return [h.x + (p.x - h.x) * t, h.y + (p.y - h.y) * t];
    };
    const b = world.stage.bounds;
    const hot = h.markedId !== null;
    c.save();
    c.beginPath();
    c.rect(b.x, b.y, b.w, b.h);
    c.clip();
    c.beginPath();
    c.moveTo(h.x, h.y);
    for (let i = 0; i <= 90; i++) c.lineTo(...at(h.view + (i / 45 - 1) * REFEREE.viewHalfAngle));
    c.closePath();
    c.fillStyle = hot ? 'rgba(255,84,62,0.34)' : 'rgba(255,240,96,0.42)';
    c.strokeStyle = hot ? 'rgba(200,40,30,0.85)' : 'rgba(170,130,10,0.75)';
    c.lineWidth = 2;
    c.fill();
    c.stroke();
    c.restore();
  }

  function blit(id, x, y, mood, frame, flip, tilt = 0, alpha = 1) {
    c.save();
    c.globalAlpha = alpha;
    c.translate(Math.round(x), Math.round(y));
    if (flip) c.scale(-1, 1);
    if (tilt) { c.translate(0, -14); c.rotate(tilt); c.translate(0, 14); }
    c.imageSmoothingEnabled = false;
    c.drawImage(sprite(id, mood, frame), -SPRITE.footX * 2, -SPRITE.footY * 2, SPRITE.w * 2, SPRITE.h * 2);
    c.restore();
  }

  function star(x, y, r, color) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const q = i % 2 ? r * 0.45 : r;
      c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    c.closePath();
    c.fillStyle = color;
    c.strokeStyle = '#2b2233';
    c.lineWidth = 2;
    c.stroke();
    c.fill();
  }

  function drawActor(world, a) {
    const kind = a.lock?.kind;
    const dizzy = kind === 'stun' || kind === 'fall' || kind === 'penalty';
    c.fillStyle = 'rgba(50,30,20,0.28)';
    c.beginPath(); c.ellipse(a.x, a.y, 19, 8, 0, 0, 7); c.fill();
    if (a.isPlayer || a.role === 'oni') {
      c.strokeStyle = a.isPlayer ? '#ffffff' : '#e02f3c';
      c.lineWidth = 4;
      c.beginPath(); c.ellipse(a.x, a.y, 23, 11, 0, 0, 7); c.stroke();
    }
    const flip = a.face.x < -0.01;
    const frame = a.moving ? 1 + (Math.floor(clock * (a.dashing ? 14 : 9)) % 2) : 0;
    const mood = dizzy ? 'dizzy' : a.slide || a.punchShow > 0 || kind === 'stiff' ? 'foul' : 'normal';
    const tilt = kind === 'fall' ? -1.45 : a.slide ? -0.85 : a.dashing ? 0.14 : 0;
    const bob = a.moving ? Math.abs(Math.sin(clock * 14)) * 3 : 0;
    blit(a.id, a.x, a.y - bob, mood, frame, flip, tilt);
    if (a.punchShow > 0) drawGlove(a);
    const top = a.y - 66;
    if (dizzy) for (let i = 0; i < 3; i++) star(a.x + Math.cos(clock * 5 + i * 2.1) * 22, top + 6 + Math.sin(clock * 5 + i * 2.1) * 6, 7, '#ffe14d');
    if (a.role === 'oni') {
      c.fillStyle = '#e02f3c';
      c.beginPath(); c.roundRect(a.x - 17, top - 20, 34, 19, 6); c.fill();
      text(T.it, a.x, top - 10, 13, '#fff', 'center', null);
    } else if (a.isPlayer) {
      text(`▼`, a.x, top - 2, 13, '#ffffff');
      text(T.you, a.x, top - 16, 14, '#ffffff');
    }
    if (a.infamy > 0 && !a.isPlayer) {
      block(a.x - 16, a.y + 13, 32, 5, '#2b2233');
      block(a.x - 15, a.y + 14, 30 * (a.infamy / SPEC.infamyMax), 3, a.infamy >= SPEC.markAt ? '#ff5a45' : '#ffc93d');
    }
    if (world.referee.markedId === a.id) text('!', a.x + 28, top + 8, 26, '#ff5a45', 'center', '#fff');
  }

  const block = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); };

  // バネ仕掛けのグローブ
  function drawGlove(a) {
    const t = 1 - a.punchShow / 0.25;
    const len = 16 + Math.sin(Math.min(1, t * 1.6) * Math.PI) * 42;
    c.save();
    c.translate(a.x, a.y - 24);
    c.rotate(Math.atan2(a.face.y, a.face.x));
    c.strokeStyle = '#6d7486';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(8, 0);
    for (let i = 1; i <= 7; i++) c.lineTo(8 + ((len - 8) * i) / 8, i % 2 ? -6 : 6);
    c.lineTo(len, 0);
    c.stroke();
    c.fillStyle = '#e8323f';
    c.strokeStyle = '#2b2233';
    c.lineWidth = 2.5;
    c.beginPath(); c.roundRect(len - 2, -12, 24, 24, 10); c.fill(); c.stroke();
    block(len - 6, -9, 7, 18, '#ffffff');
    c.restore();
  }

  function drawFx() {
    for (const f of fx) {
      const k = 1 - f.age / f.life;
      c.globalAlpha = Math.min(1, k * 2);
      if (f.kind === 'dust') {
        c.fillStyle = '#fff3d9';
        c.beginPath(); c.arc(f.x, f.y, f.r * (1.4 - k * 0.6), 0, 7); c.fill();
      } else if (f.kind === 'burst') star(f.x, f.y, 14 + (1 - k) * 30, '#fff7c2');
      else text(f.str, f.x, f.y, 19, f.color);
    }
    c.globalAlpha = 1;
  }

  function drawBubble(x, y, str) {
    c.font = `700 14px ${FONT}`;
    const w = c.measureText(str).width + 20;
    const cx = Math.max(w / 2 + 6, Math.min(VIEW.w - w / 2 - 6, x));
    c.fillStyle = '#fff';
    c.strokeStyle = '#2b2233';
    c.lineWidth = 2.5;
    c.beginPath(); c.roundRect(cx - w / 2, y - 14, w, 28, 10); c.stroke(); c.fill();
    text(str, cx, y + 1, 14, '#2b2233', 'center', null);
  }

  function gauge(x, y, w, label, ratio, color, tick) {
    text(label, x, y, 13, '#fff', 'left');
    const gx = x + (LANG === 'ja' ? 66 : 78);
    block(gx - 2, y - 9, w + 4, 18, '#2b2233');
    block(gx, y - 7, w, 14, '#554a61');
    block(gx, y - 7, w * ratio, 14, color);
    if (tick) block(gx + w * tick - 1, y - 7, 2, 14, '#fff');
  }

  function drawHud(world) {
    const me = world.actors.find((a) => a.isPlayer);
    block(0, 0, VIEW.w, 44, 'rgba(43,34,51,0.82)');
    gauge(16, 22, 170, T.stamina, me.stamina / SPEC.staminaMax, me.exhausted ? '#9a93a5' : '#5fd18a');
    const sec = Math.ceil(world.timeLeft);
    text(String(sec), VIEW.w / 2, 23, 30, sec <= 10 && world.phase === 'play' ? '#ff7b6b' : '#fff');
    gauge(VIEW.w - 266, 22, 170, T.infamy, me.infamy / SPEC.infamyMax, me.infamy >= SPEC.markAt ? '#ff5a45' : '#ffc93d', SPEC.markAt / SPEC.infamyMax);
    const marked = world.referee.markedId === me.id;
    if (marked || canSee(world, me)) text(`${marked ? '⚠ ' : ''}${marked ? T.marked : T.watched}`, VIEW.w - 290, 23, 15, marked ? '#ff8b78' : '#ffe14d', 'right');
  }

  function render(world, dt, overlay = true) {
    clock += dt;
    if (!ground) ground = buildGround(world.stage, VIEW.w, VIEW.h, scale);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(ground, 0, 0);
    c.setTransform(scale, 0, 0, scale, 0, 0);
    drawCone(world);
    const h = world.referee;
    const items = [
      ...world.stage.obstacles.map((o) => ({ y: o.y + o.h, draw: () => drawObstacle(c, o) })),
      ...world.actors.map((a) => ({ y: a.y, draw: () => drawActor(world, a) })),
      { y: h.y, draw: () => {
        c.fillStyle = 'rgba(50,30,20,0.28)';
        c.beginPath(); c.ellipse(h.x, h.y, 19, 8, 0, 0, 7); c.fill();
        blit('hoo', h.x, h.y, 'normal', 1 + (Math.floor(clock * 6) % 2), Math.cos(h.view) < 0);
      } },
    ].sort((p, q) => p.y - q.y);
    for (const i of items) i.draw();
    fx = fx.filter((f) => (f.age += dt) < f.life);
    for (const f of fx) { f.x += f.vx * dt; f.y += f.vy * dt; }
    drawFx();
    for (const [id, b] of bubbles) {
      if ((b.left -= dt) <= 0) { bubbles.delete(id); continue; }
      const who = id === 'hoo' ? h : world.actors.find((a) => a.id === id);
      drawBubble(who.x, Math.max(62, who.y - 88), b.text);
    }
    if (!overlay) return;
    drawHud(world);
    if (world.phase === 'countdown') {
      const oni = world.actors.find((a) => a.role === 'oni');
      text(T.itIs(T.names[oni.id]), VIEW.w / 2, 280, 30, '#fff');
      text(String(Math.ceil(world.countdown)), VIEW.w / 2, 340, 72, '#ffe14d');
    } else if (banner && (banner.left -= dt) > 0) text(banner.str, VIEW.w / 2, 120, 34, '#ffe14d');
  }

  addEventListener('resize', resize);
  resize();
  return { render, react, reset() { fx = []; bubbles = new Map(); banner = null; } };
}
