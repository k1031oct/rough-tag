// ワールドの状態を読んで3Dで描く。ロジックの状態は変更しない。
import * as THREE from 'three';
import { FOULS, TUNE } from '../logic/config.js';
import { SFX } from './audio.js';
import { animate } from './animate.js';
import { createCamera } from './camera.js';
import { createCharacter } from './characters.js';
import { createCone } from './coneMesh.js';
import { createEffects } from './effects.js';
import { createHud } from './hud.js';
import { createProps } from './props.js';
import { createStage } from './stageMesh.js';
import { T } from './strings.js';

const BENCH = 58; // 捕まったキャラが座る間隔

const LAYERS = 7; // 毛足の層数
const EYE_HEIGHT = 43;

export function createRenderer({ view, hud: hudCanvas, stage, quality: forced }) {
  const gl = new THREE.WebGLRenderer({ canvas: view, antialias: true, alpha: true, powerPreference: 'high-performance' });
  gl.toneMapping = THREE.NeutralToneMapping;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#79b65c');

  // 画質：重い端末では実測のコマ時間を見て段階的に下げる
  const quality = { layers: { value: LAYERS }, maxLayers: LAYERS, meshes: [], level: 0 };
  function setQuality(level) {
    quality.level = level;
    quality.layers.value = [LAYERS, 4, 1][level];
    for (const m of quality.meshes) m.count = quality.layers.value;
    if (sun.castShadow !== level < 2) sun.castShadow = level < 2;
    resize();
  }

  scene.add(new THREE.HemisphereLight('#eaf4ff', '#c99a63', 1.75));
  const sun = new THREE.DirectionalLight('#fff0d4', 2.5);
  const b = stage.bounds;
  sun.target.position.set(b.x + b.w / 2, 0, b.y + b.h / 2);
  sun.position.set(sun.target.position.x - 330, 760, sun.target.position.z + 210);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 4;
  sun.shadow.normalBias = 1.2;
  Object.assign(sun.shadow.camera, { left: -560, right: 560, top: 420, bottom: -420, near: 200, far: 1500 });
  scene.add(sun, sun.target);

  const { camera, fit, follow, showcase } = createCamera(b);
  const ground = createStage(stage, quality);
  const cone = createCone(EYE_HEIGHT);
  const effects = createEffects();
  const props = createProps();
  scene.add(ground.group, cone.group, effects.group, props.group);

  const cast = new Map();
  const actor = (id, look = id) => {
    if (!cast.has(id)) {
      const ch = createCharacter(look, quality);
      cast.set(id, ch);
      scene.add(ch.root);
    }
    return cast.get(id);
  };

  // 足元の輪：プレイヤーは白、鬼は赤。物陰でも場所が分かるよう、隠れた部分も薄く出す
  const marker = (color) => {
    const g = new THREE.Group();
    for (const depthTest of [true, false]) {
      const m = new THREE.Mesh(new THREE.RingGeometry(18, 23, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: depthTest ? 0.95 : 0.22, depthTest, depthWrite: false, toneMapped: false }));
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 3;
      g.add(m);
    }
    scene.add(g);
    return g;
  };
  const meRing = marker('#ffffff');
  const oniRing = marker('#ff2536');

  const hud = createHud(hudCanvas);
  let floats = [];
  let bubbles = new Map();
  let banner = null;

  function resize() {
    const w = Math.max(1, innerWidth);
    const h = Math.max(1, innerHeight);
    const dpr = devicePixelRatio || 1;
    gl.setPixelRatio(Math.min(dpr, [2, 1.25, 1][quality.level]));
    gl.setSize(w, h, false);
    hud.resize(w, h, Math.min(dpr, 2));
    fit(w / h, hud.barRatio());
  }

  const float = (str, a, color, lift) => floats.push({ str, id: a.id, color, lift, age: 0, life: 1.3 });

  // ロジックで起きたことを演出と音に変える
  function react(world) {
    const by = (id) => world.actors.find((a) => a.id === id);
    for (const e of world.events) {
      const a = by(e.id);
      if (e.type === 'start') { SFX.start(); banner = { str: T.go[world.mode], left: 0.9 }; }
      if (e.type === 'foul') {
        SFX[e.kind]();
        if (e.kind === 'sand') effects.sand(a.x, a.y, a.face);
        else if (e.kind === 'lure') {
          props.wave(a.x, a.y, FOULS.lure.range);
          bubbles.set(a.id, { text: T.help, left: 1.6 });
        } else if (e.kind !== 'punch' && e.kind !== 'reach') effects.dust(a.x, a.y);
      }
      if (e.type === 'hit') {
        const t = by(e.targetId);
        if (t && e.kind !== 'lure') {
          SFX.hit();
          effects.burst(t.x, t.y);
          effects.dust(t.x, t.y, 6);
        }
        if (Math.random() < 0.35 && !a.isPlayer) bubbles.set(a.id, { text: T.lines[a.id], left: 1.6 });
      }
      if (e.type === 'unseen' && a.isPlayer) float(T.unseen, a, '#b8f5c0');
      if (e.type === 'land') effects.dust(a.x, a.y, 20, 1.5);
      if (e.type === 'rumor') float(T.rumor(e.amount), a, '#ffc93d');
      if (e.type === 'crash') { SFX.crash(); effects.dust(a.x, a.y, 14, 1.4); }
      if (e.type === 'witness') { SFX.witness(); float(T.seen(e.amount), a, '#ffd84d'); }
      if (e.type === 'mark' || e.type === 'penalty') bubbles.set('hoo', { text: T.saw, left: 1.8 });
      if (e.type === 'penalty') { SFX.penalty(); float(T.penalty, a, '#ff7b6b', 24); }
      if (e.type === 'tag') {
        SFX.tag();
        effects.burst(a.x, a.y);
        if (world.mode === 'oni') banner = { str: T.left(world.actors.filter((o) => o.role === 'runner').length), left: 1.1 };
        else if (!a.isPlayer) banner = { str: T.itIs(T.names[a.id]), left: 1.3 };
      }
      if (e.type === 'over') SFX[e.outcome === 'escaped' || e.outcome === 'sweep' ? 'win' : 'lose']();
    }
  }

  const TO_CAMERA = { x: 0, y: 1 };
  function poseAll(world, dt) {
    const waiting = world.phase === 'countdown';
    let seat = 0;
    for (const a of world.actors) {
      const lock = a.lock?.kind ?? null;
      const g = lock === 'penalty' ? null : a.gesture;
      const out = a.role === 'out';
      // つかまったキャラは、奥の柵の外に並んで座る
      const at = out ? { x: b.x + b.w / 2 + (seat++ - 2) * BENCH, y: b.y - 14 } : a;
      animate(actor(a.id), {
        x: at.x, y: at.y,
        face: out || (waiting && !a.moving) ? TO_CAMERA : g?.face ?? a.face,
        moving: a.moving, dashing: a.dashing,
        act: out ? 'out' : a.motion && !(g?.kind === 'push') ? a.motion.kind : g && lock !== 'fall' && lock !== 'stun' ? g.kind : lock,
        punch: g && (g.kind === 'punch' || g.kind === 'reach') ? g.left / TUNE.gestureTime : 0,
        reach: g?.kind === 'reach' ? g.length ?? FOULS.reach.range : 62,
        oni: a.role === 'oni', wobble: a.wobble > 0 && !out,
      }, dt);
      if (dt > 0 && !out) {
        if (a.motion && a.motion.kind !== 'dive' && Math.random() < 0.6) effects.dust(a.x, a.y, 1, 0.4);
        if (a.blind > 0 && Math.random() < 0.25) effects.sand(a.x, a.y, { x: 0, y: 0 }, 1);
      }
    }
    // 葉っぱ人形：タヌケルそっくりで、大きな葉っぱが目印
    for (const [id, ch] of cast) if (id.startsWith('decoy')) ch.root.visible = false;
    props.update(world, dt);
    world.decoys.forEach((d, i) => {
      const ch = actor(`decoy${i}`, d.owner);
      animate(ch, { x: d.x, y: d.y, face: TO_CAMERA, moving: false, dashing: false, act: null, oni: d.side === 'oni' }, dt);
      props.leafOver(i, d.x, 74 + Math.sin(world.clock * 6) * 2, d.y);
    });
    const h = world.referee;
    const hoo = actor('hoo');
    const moved = hoo.at ? Math.hypot(h.x - hoo.at.x, h.y - hoo.at.y) : 0;
    if (dt > 0) hoo.at = { x: h.x, y: h.y };
    animate(hoo, { x: h.x, y: h.y, face: { x: Math.cos(h.view), y: Math.sin(h.view) }, moving: moved > 0.05, dashing: false, act: null }, dt);
    hoo.setLens?.(h.markedId !== null);

    const me = world.actors.find((a) => a.isPlayer);
    const oni = world.actors.find((a) => a.role === 'oni');
    meRing.position.set(me.x, 1.2, me.y);
    oniRing.position.set(oni.x, 1.2, oni.y);
    return me;
  }

  // タイトル画面の顔見せ。ピョコが隣のハリキを殴って、どんなゲームかを一目で伝える
  const LINEUP = ['puko', 'dogu', 'pyoko', 'hariki', 'tanukeru', 'kuroe', 'hoo'];
  const SPOT = { x: 470, z: 474, gap: 58 };
  let titleClock = 1.2;
  function poseTitle(dt) {
    props.hide();
    for (const [id, ch] of cast) ch.root.visible = !id.startsWith('decoy');
    const before = titleClock;
    titleClock = (titleClock + dt) % 3.4;
    const punch = Math.max(0, 1 - titleClock / 0.4);
    LINEUP.forEach((id, i) => {
      const ch = actor(id);
      const hit = id === 'hariki' && titleClock > 0.12 && titleClock < 2;
      const hitter = id === 'pyoko' && (titleClock < 0.5 || titleClock > 3.1);
      const x = SPOT.x + (i - 3) * SPOT.gap;
      animate(ch, { x, y: SPOT.z, face: hitter ? { x: 1, y: 0.35 } : { x: 0, y: 1 }, moving: false, dashing: false, act: hit ? 'stun' : hitter && punch ? 'punch' : null, punch: hitter ? punch : 0 }, dt);
      if (hit && before <= 0.12) effects.burst(x, SPOT.z);
    });
    // 背の低い画面では文字の場所を優先する（#cast の高さと揃える）
    const tall = innerHeight >= 600;
    const width = camera.aspect < 1 ? 7.6 : (tall ? 6.2 : 8.4) * camera.aspect;
    showcase(SPOT.x, SPOT.z, SPOT.gap * width, tall ? 0.34 : 0.56);
  }

  const v = new THREE.Vector3();
  const project = (id, height) => {
    const p = actor(id).root.position;
    v.set(p.x, height, p.z).project(camera);
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 };
  };

  // コマ時間の実測で画質を下げる（上げ直しはしない）
  let slow = 0;
  let counted = 0;
  function watchSpeed(raw) {
    if (forced !== undefined || quality.level >= 2 || raw > 0.5) return;
    counted++;
    if (counted < 30) return; // 起動直後の引っかかりは数えない
    slow = slow * 0.97 + raw * 0.03;
    if (counted > 120 && slow > 1 / 42) {
      counted = 0;
      slow = 0;
      setQuality(quality.level + 1);
    }
  }

  function render(world, dt, overlay = true, raw = dt) {
    if (overlay) watchSpeed(raw);
    cone.group.visible = meRing.visible = oniRing.visible = overlay;
    if (overlay) {
      const me = poseAll(world, dt);
      cone.update(world);
      follow(me, dt);
      ground.update([...world.actors, world.referee], camera, dt);
    } else {
      poseTitle(dt);
      ground.update([], camera, 1);
    }
    effects.update(dt);
    gl.render(scene, camera);

    hud.clear();
    floats = floats.filter((f) => (f.age += dt) < f.life);
    for (const [id, q] of bubbles) if ((q.left -= dt) <= 0) bubbles.delete(id);
    if (banner) banner.left -= dt;
    if (overlay) hud.draw(world, project, { floats, bubbles, banner });
  }

  // キャラの顔写真を1枚の canvas に描く（選択画面用）
  function portrait(id, size = 220) {
    const others = scene.children.filter((o) => o.visible && !o.isLight && o !== actor(id).root);
    for (const o of others) o.visible = false;
    const [bg, ch, cam] = [scene.background, actor(id), new THREE.PerspectiveCamera(20, 1, 10, 900)];
    scene.background = null;
    for (let i = 0; i < 20; i++) animate(ch, { x: SPOT.x, y: SPOT.z, face: { x: 0.25, y: 1 }, moving: false, dashing: false, act: null }, 0.05);
    cam.position.set(SPOT.x, 76, SPOT.z + 235);
    cam.lookAt(SPOT.x, 37, SPOT.z);
    gl.setPixelRatio(1);
    gl.setSize(size, size, false);
    gl.setClearColor(0, 0);
    gl.render(scene, cam);
    const out = document.createElement('canvas');
    out.width = out.height = size;
    out.getContext('2d').drawImage(view, 0, 0);
    for (const o of others) o.visible = true;
    scene.background = bg;
    resize();
    return out;
  }

  addEventListener('resize', resize);
  setQuality(forced ?? 0);
  return {
    render, react, portrait,
    reset() { floats = []; bubbles = new Map(); banner = null; effects.reset(); props.reset(); actor('decoy0', 'tanukeru').root.visible = false; },
    info: () => ({ level: quality.level, calls: gl.info.render.calls, triangles: gl.info.render.triangles }),
    debug: { cast, camera, scene, TUNE },
  };
}
