// ワールドの状態を読んで3Dで描く。ロジックの状態は変更しない。
import * as THREE from 'three';
import { FOULS, TUNE } from '../logic/config.js';
import { CHARACTER_IDS } from '../logic/characters.js';
import { concealed, surfaceAt } from '../logic/terrain.js';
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

const SLY_TIME = 1.1; // 犯則の瞬間から悪い顔を続ける時間
const FEAR = 135; // 鬼がこれより近いと怯える
const EYE_HEIGHT = 34;

export function createRenderer({ view, hud: hudCanvas, stage, quality: forced }) {
  const gl = new THREE.WebGLRenderer({ canvas: view, antialias: true, alpha: true, powerPreference: 'high-performance' });
  gl.toneMapping = THREE.NeutralToneMapping;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#cfe8ec', 900, 2900);

  // 画質：重い端末では実測のコマ時間を見て段階的に下げる
  const quality = { level: 0 };
  function setQuality(level) {
    quality.level = level;
    if (sun.castShadow !== level < 2) sun.castShadow = level < 2;
    resize();
  }

  // 主光（影あり）を強く、空からの光を弱くして明暗差を付け、反対側から寒色の光で輪郭を起こす
  scene.add(new THREE.HemisphereLight('#dcecff', '#d0a070', 1.7));
  const sun = new THREE.DirectionalLight('#fff0d2', 3.1);
  const back = new THREE.DirectionalLight('#a9c8ff', 1.1);
  back.position.set(500, 300, -600);
  scene.add(back);
  const b = stage.bounds;
  sun.target.position.set(b.x + b.w / 2, 0, b.y + b.h / 2);
  sun.position.set(sun.target.position.x - 330, 760, sun.target.position.z + 210);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 4;
  sun.shadow.normalBias = 1.2;
  Object.assign(sun.shadow.camera, { left: -560, right: 560, top: 420, bottom: -420, near: 200, far: 1500 });
  scene.add(sun, sun.target);

  const eye = createCamera(b);
  const { camera } = eye;
  const ground = createStage(stage);
  const cone = createCone(EYE_HEIGHT);
  const effects = createEffects();
  const props = createProps();
  scene.add(ground.group, cone.group, effects.group, props.group);

  const cast = new Map();
  let looks = {}; // キャラごとの着せ替え { [id]: { skin, accessory } }
  const lookKey = (id) => `${looks[id]?.skin}/${looks[id]?.accessory}`;
  const actor = (id, model = id) => {
    if (!cast.has(id)) {
      const ch = createCharacter(model, looks[model]);
      Object.assign(ch, { model, key: lookKey(model) });
      cast.set(id, ch);
      scene.add(ch.root);
    }
    return cast.get(id);
  };

  // 着せ替えを反映する。見た目が変わるキャラだけ作り直す
  function dress(next) {
    looks = next;
    for (const [id, ch] of [...cast]) {
      if (ch.key === lookKey(ch.model)) continue;
      cast.delete(id);
      actor(id, ch.model); // 先に作り、描画の準備を使い回してから古い方を片付ける
      scene.remove(ch.root);
      ch.root.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    }
  }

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
    eye.resize(w / h);
  }

  const float = (str, a, color, lift) => floats.push({ str, id: a.id, color, lift, age: 0, life: 1.3 });

  // ロジックで起きたことを演出と音に変える
  function react(world) {
    const by = (id) => world.actors.find((a) => a.id === id);
    for (const e of world.events) {
      const a = by(e.id);
      if (e.type === 'start') { SFX.start(); banner = { str: T.go[world.mode], left: 0.9 }; }
      if (e.type === 'foul') {
        actor(e.id).sly = SLY_TIME;
        SFX[e.kind]();
        if (e.kind === 'sand') effects.sand(a.x, a.y, a.face);
        else if (e.kind === 'lure') {
          props.wave(a.x, a.y, FOULS.lure.range);
          bubbles.set(a.id, { text: T.help, left: 1.6 });
        } else if (e.kind !== 'punch' && e.kind !== 'reach') effects.dust(a.x, a.y, 8, 1, a.z);
      }
      if (e.type === 'hit') {
        const t = by(e.targetId);
        if (t && e.kind !== 'lure') {
          SFX.hit();
          effects.burst(t.x, t.y, t.z);
          effects.dust(t.x, t.y, 6, 1, t.z);
        }
        if (Math.random() < 0.35 && !a.isPlayer) bubbles.set(a.id, { text: T.lines[a.id], left: 1.6 });
      }
      if (e.type === 'unseen' && a.isPlayer) float(T.unseen, a, '#b8f5c0');
      if (e.type === 'land') effects.dust(a.x, a.y, 20, 1.5);
      if (e.type === 'jump') SFX.jump(a.isPlayer);
      if (e.type === 'landed') effects.dust(a.x, a.y, 5, 0.7, a.z);
      if (e.type === 'rustle') { SFX.rustle(a.isPlayer); effects.splash(a.x, a.y, 'leaf'); }
      if (e.type === 'chute') SFX.chute(a.isPlayer);
      if (e.type === 'fling') { SFX.fling(); effects.burst(a.x, a.y); }
      if (e.type === 'slip') { SFX.slip(); effects.splash(a.x, a.y, 'water', 16); float(T.slip, a, '#a8e4ff'); }
      if (e.type === 'drop') { SFX.crash(); effects.dust(a.x, a.y, 18, 1.6, a.z); float(T.drop, a, '#ffc93d'); }
      if (e.type === 'grab') { SFX.grab(); if (!a.isPlayer) bubbles.set(a.id, { text: T.struggling, left: 1.2 }); }
      if (e.type === 'wriggle') { actor(a.id).sly = SLY_TIME; SFX.wriggle(); bubbles.delete(a.id); float(T.wriggled, a, '#8ff0ac', 24); }
      if (e.type === 'rescue') { bubbles.delete(a.id); float(T.rescued, a, '#8ff0ac', 24); }
      if (e.type === 'rumor') float(T.rumor(e.amount), a, '#ffc93d');
      if (e.type === 'crash') { SFX.crash(); effects.dust(a.x, a.y, 14, 1.4); }
      if (e.type === 'witness') { actor('hoo').mad = 1.6; SFX.witness(); float(T.seen(e.amount), a, '#ffd84d'); }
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

  // 表情。スタンと転倒の目は animate 側で優先される
  function moodOf(world, a, oni) {
    const ch = actor(a.id);
    const won = world.result && (a.role === 'oni' ? world.result.outcome !== 'escaped' && world.result.outcome !== 'timeup' : a.role === 'runner' && world.result.outcome !== 'caught');
    if (won) return 'happy';
    if (ch.sly > 0) return 'foul';
    if (a.role === 'out') return 'normal';
    if (a.lock?.kind === 'grab') return 'foul';
    if (a.lock?.kind === 'held') return 'scared';
    if (world.referee.markedId === a.id) return 'scared';
    return a !== oni && !oni.lock && Math.hypot(a.x - oni.x, a.y - oni.y) < FEAR && !concealed(a) ? 'scared' : 'normal';
  }
  // 足元の輪は、跳んでいる間も着地する面に残す
  const floorOf = (world, a) => surfaceAt(world.stage, a.x, a.y, a.z).z;
  function poseAll(world, dt) {
    const oni = world.actors.find((a) => a.role === 'oni');
    for (const ch of cast.values()) if (ch.sly > 0) ch.sly -= dt;
    let seat = 0;
    for (const a of world.actors) {
      const lock = a.lock?.kind ?? null;
      const g = lock === 'penalty' ? null : a.gesture;
      const out = a.role === 'out';
      // つかまったキャラは、奥の柵の外に並んで座る
      const at = out ? { x: b.x + b.w / 2 + (seat++ - 2) * BENCH, y: b.y - 14 } : a;
      animate(actor(a.id), {
        x: at.x, y: at.y, z: out ? 0 : a.z,
        face: out ? TO_CAMERA : g?.face ?? a.face,
        moving: a.moving, dashing: a.dashing,
        act: out ? 'out' : a.motion ? a.motion.kind : g && lock !== 'fall' && lock !== 'stun' && lock !== 'held' ? g.kind : lock ?? (a.climbing ? 'climb' : a.air ? 'jump' : null),
        punch: g && (g.kind === 'punch' || g.kind === 'reach') ? g.left / TUNE.gestureTime : 0,
        reach: g?.kind === 'reach' ? g.length ?? FOULS.reach.range : 62,
        oni: a.role === 'oni', wobble: a.wobble > 0 && !out, mood: moodOf(world, a, oni),
      }, dt);
      if (dt > 0 && !out) {
        if (a.motion && a.motion.kind !== 'dive' && a.motion.kind !== 'chute' && !a.air && Math.random() < 0.6) effects[a.zone === 'puddle' ? 'splash' : 'dust'](a.x, a.y, ...(a.zone === 'puddle' ? ['water', 1] : [1, 0.4, a.z]));
        if (a.blind > 0 && Math.random() < 0.25) effects.sand(a.x, a.y, { x: 0, y: 0 }, 1);
      }
    }
    // 葉っぱ人形：タヌケルそっくりで、大きな葉っぱが目印
    for (const [id, ch] of cast) if (id.startsWith('decoy')) ch.root.visible = false;
    props.update(world, dt);
    world.decoys.forEach((d, i) => {
      const ch = actor(`decoy${i}`, d.owner);
      animate(ch, { x: d.x, y: d.y, z: d.z ?? 0, face: TO_CAMERA, moving: false, dashing: false, act: null, oni: d.side === 'oni' }, dt);
      props.leafOver(i, d.x, (d.z ?? 0) + 66 + Math.sin(world.clock * 6) * 2, d.y);
    });
    const h = world.referee;
    const hoo = actor('hoo');
    const moved = hoo.at ? Math.hypot(h.x - hoo.at.x, h.y - hoo.at.y) : 0;
    if (dt > 0) hoo.at = { x: h.x, y: h.y };
    animate(hoo, { x: h.x, y: h.y, face: { x: Math.cos(h.view), y: Math.sin(h.view) }, moving: moved > 0.05, dashing: false, act: null, mood: hoo.mad > 0 ? 'angry' : 'normal' }, dt);
    if (hoo.mad > 0) hoo.mad -= dt;
    hoo.setLens?.(h.markedId !== null);

    const me = world.actors.find((a) => a.isPlayer);
    meRing.position.set(me.x, 1.2 + floorOf(world, me), me.y);
    oniRing.position.set(oni.x, 1.2 + floorOf(world, oni), oni.y);
    return me;
  }

  // タイトル画面の顔見せ。ピョコが隣のハリキを殴って、どんなゲームかを一目で伝える
  // ホーム画面：選択中のキャラを手前に大きく、ほかのキャラを校庭に置く
  const SPOT = { x: 290, z: 480 };
  const AROUND = [[190, 378], [234, 378], [372, 384], [292, 262], [404, 300]]; // 先頭の2体は殴る役と殴られる役
  const SCENE = 3.4; // 奥の殴り合いの周期（秒）
  const JAB = 7; // 手前のキャラがパンチを見せる周期（秒）
  let hero = 'pyoko';
  let dressing = false; // カスタマイズ画面では、ゆっくり回して全身を見せる
  let clock = 0;
  let cheer = 0;
  function poseHome(dt) {
    props.hide();
    for (const [id, ch] of cast) ch.root.visible = !id.startsWith('decoy');
    const was = clock % SCENE;
    clock += dt;
    cheer = Math.max(0, cheer - dt);

    const t = clock % JAB;
    const jab = !dressing && t > JAB - 1.2; // 悪い顔 → パンチ → 笑顔
    const punch = jab ? Math.max(0, 1 - Math.max(0, t - JAB + 0.6) / 0.4) : 0;
    const a = Math.PI / 2 + (dressing ? Math.sin(clock * 0.8) * 1.15 : 0.12 + Math.sin(clock * 0.5) * 0.22);
    animate(actor(hero), {
      x: SPOT.x, y: SPOT.z, face: { x: Math.cos(a), y: Math.sin(a) }, moving: false, dashing: false, idle: true,
      act: jab && t > JAB - 0.6 && punch > 0 ? 'punch' : null, punch: t > JAB - 0.6 ? punch : 0,
      mood: cheer > 0 || (!dressing && clock > JAB && t < 1.4) ? 'happy' : jab ? 'foul' : 'normal',
    }, dt);

    const now = clock % SCENE;
    const hit = now > 0.12 && now < 2;
    const swing = Math.max(0, 1 - now / 0.4);
    CHARACTER_IDS.filter((id) => id !== hero).forEach((id, i) => {
      const [x, y] = AROUND[i];
      const hitter = i === 0 && (now < 0.5 || now > 3.1);
      const act = i === 1 && hit ? 'stun' : hitter && swing ? 'punch' : null;
      animate(actor(id), { x, y, face: hitter ? { x: 1, y: 0.2 } : { x: (SPOT.x - 40 - x) / 260, y: 1 }, moving: false, dashing: false, idle: i > 1, act, punch: hitter ? swing : 0, mood: hitter ? 'foul' : 'normal' }, dt);
    });
    if (hit && was <= 0.12) effects.burst(...AROUND[1]);
    animate(actor('hoo'), { x: 420, y: 215, face: { x: Math.cos(clock * 0.4) * 0.8, y: 1 }, moving: false, dashing: false, act: null }, dt);
    ground.front.visible = false;
    scene.fog.far = 9000;
    eye.home(SPOT.x, SPOT.z);
  }

  const v = new THREE.Vector3();
  const project = (id, height) => {
    const p = actor(id).root.position;
    v.set(p.x, p.y + height, p.z).project(camera);
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2, front: v.z < 1 };
  };

  // プレイヤーから見た方向（画面の右を x、上を y とする）と距離
  const bearing = (id) => {
    const p = actor(id).root.position;
    const [dx, dz] = [p.x - meRing.position.x, p.z - meRing.position.z];
    const [c, s] = [Math.cos(eye.heading()), Math.sin(eye.heading())];
    return { x: dz * c - dx * s, y: dx * c + dz * s, far: Math.hypot(dx, dz) };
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
      ground.front.visible = true;
      scene.fog.far = 2900;
      eye.follow(me, dt);
      ground.update([me], camera, dt, world.actors);
    } else {
      poseHome(dt);
      ground.update([], camera, dt);
    }
    effects.update(dt);
    gl.render(scene, camera);

    hud.clear();
    floats = floats.filter((f) => (f.age += dt) < f.life);
    for (const [id, q] of bubbles) if ((q.left -= dt) <= 0) bubbles.delete(id);
    if (banner) banner.left -= dt;
    if (overlay) hud.draw(world, project, bearing, { floats, bubbles, banner });
  }

  // キャラの顔写真を1枚の canvas に描く（選択画面用）
  function portrait(id, { size = 220, mood = 'normal' } = {}) {
    const others = scene.children.filter((o) => o.visible && !o.isLight && o !== actor(id).root);
    for (const o of others) o.visible = false;
    const [bg, ch, cam] = [scene.background, actor(id), new THREE.PerspectiveCamera(20, 1, 10, 900)];
    scene.background = null;
    for (let i = 0; i < 20; i++) animate(ch, { x: SPOT.x, y: SPOT.z, face: { x: 0.2, y: 1 }, moving: false, dashing: false, act: null, mood }, 0.05);
    cam.position.set(SPOT.x, 62, SPOT.z + 235);
    cam.lookAt(SPOT.x, 33, SPOT.z);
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
    render, react, portrait, dress,
    // ホーム画面で手前に映すキャラ
    showHero(id, turning = false) { if (hero !== id || dressing !== turning) clock = 0; hero = id; dressing = turning; },
    cheer() { cheer = 1.2; },
    heading: eye.heading,
    turn: eye.turn,
    // ラウンドの始まり：プレイヤーの背後から鬼（自分が鬼なら場の中央）の方を見る
    reset(world) {
      const me = world.actors.find((a) => a.isPlayer);
      const oni = world.actors.find((a) => a.role === 'oni');
      eye.reset(me, me === oni ? { x: b.x + b.w / 2, y: b.y + b.h - 60 } : oni);
      for (const ch of cast.values()) ch.sly = ch.mad = 0;
      floats = []; bubbles = new Map(); banner = null; effects.reset(); props.reset(); actor('decoy0', 'tanukeru').root.visible = false;
    },
    info: () => ({ level: quality.level, calls: gl.info.render.calls, triangles: gl.info.render.triangles, geometries: gl.info.memory.geometries, textures: gl.info.memory.textures }),
    debug: { cast, camera, scene, TUNE },
  };
}
