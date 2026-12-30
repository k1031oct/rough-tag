// ワールドの状態を読んで3Dで描く。ロジックの状態は変更しない。
import * as THREE from 'three';
import { FOULS, TUNE } from '../logic/config.js';
import { CHARACTERS, CHARACTER_IDS } from '../logic/characters.js';
import { emoteOf } from '../meta/shop.js';
import { SCHOOLYARD } from '../logic/stages.js';
import { concealed, surfaceAt } from '../logic/terrain.js';
import { SFX } from './audio.js';
import { animate, jolt } from './animate.js';
import { createCamera } from './camera.js';
import { createCharacter } from './characters.js';
import { createCone } from './coneMesh.js';
import { createEffects } from './effects.js';
import { createFlats } from './flats.js';
import { trinketOf } from './cosmetics.js';
import { EMOTE_POSES } from './emotes.js';
import { createHud } from './hud.js';
import { FLAIR, PERSONA } from './persona.js';
import { PLACES, createPlaces } from './places.js';
import { createLighting } from './lighting.js';
import { setFine } from './materials.js';
import { createProps } from './props.js';
import { createRelay } from './relay.js';
import { blobTexture } from './textures.js';
import { mapFrame } from './stageMap.js';
import { createStage } from './stageMesh.js';
import { AWAY, CLEARED, HERO, LOOP, START, TITLE_STALL, beat, impact, titleCast } from './titleScene.js';
import { LANG, T, foulName } from './strings.js';

const SLY_TIME = 1.1; // 犯則の瞬間から悪い顔を続ける時間
const FEAR = 135; // 鬼がこれより近いと怯える
const EYE_HEIGHT = 34;
const MAP_TILT = 1.12; // 見取り図を撮る角度（ラジアン。真上が π/2）

export function createRenderer({ view, hud: hudCanvas, stage, quality: forced }) {
  const gl = new THREE.WebGLRenderer({ canvas: view, antialias: true, alpha: true, powerPreference: 'high-performance' });
  gl.toneMapping = THREE.NeutralToneMapping;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#cfe8ec', 900, 2900);

  // 画質：重い端末では実測のコマ時間を見て段階的に下げる
  const quality = { level: 0 };
  // 0: すべて / 1: 輪郭の毛をなくし、解像度と影の細かさを下げる / 2: 影・映り込み・細かい凹凸・草をやめる（足元の丸い影は残る）
  function setQuality(level) {
    quality.level = level;
    light.setLevel(level);
    setFine(level < 2);
    for (const g of Object.values(grounds)) g.setLevel(level);
    for (const ch of cast.values()) trim(ch);
    resize();
  }

  const b = stage.bounds;
  const light = createLighting(gl, scene, b);

  const eye = createCamera(b);
  const { camera } = eye;
  // ステージの景色は、初めて使うときに作り、あとは切り替えるだけにする。広さはどれも同じ
  const grounds = {};
  let ground = null;
  function useStage(next) {
    if (ground === grounds[next.id] && ground) return;
    if (ground) ground.group.visible = false;
    if (!grounds[next.id]) {
      grounds[next.id] = createStage(next);
      grounds[next.id].setLevel(quality.level);
      scene.add(grounds[next.id].group);
    }
    ground = grounds[next.id];
    ground.group.visible = true;
  }
  useStage(stage);
  const cone = createCone(EYE_HEIGHT);
  const effects = createEffects();
  const props = createProps();
  const places = createPlaces();
  scene.add(cone.group, effects.group, props.group, places.group);

  const cast = new Map();
  const trim = (ch) => { for (const m of ch.fringe) m.visible = quality.level === 0; }; // 毛の房は最高画質だけ
  let looks = {}; // キャラごとの着せ替え { [id]: { skin, accessory } }
  const lookKey = (id) => `${looks[id]?.skin}/${looks[id]?.accessory}`;
  const actor = (id, model = id) => {
    if (!cast.has(id)) {
      const ch = createCharacter(model, looks[model]);
      trim(ch);
      Object.assign(ch, { model, key: lookKey(model) });
      cast.set(id, ch);
      scene.add(ch.root);
    }
    return cast.get(id);
  };

  // 着せ替えを反映する。見た目が変わるキャラだけ、次に描くときに作り直す。
  // 走り去る途中のキャラは、画面の外へ出るまで着替えない（試着したまま入れ替わったとき、走りながら色が変わらないように）
  function refit(ids = [...cast.keys()].filter((id) => !relay.leaving(id))) {
    for (const id of ids) {
      const ch = cast.get(id);
      if (!ch || ch.key === lookKey(ch.model)) continue;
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
  const flats = createFlats(view.parentElement, view);
  let fakes = []; // いま出ている葉っぱ人形
  let floats = [];
  let bubbles = new Map();
  let banner = null;

  function resize() {
    const w = Math.max(1, innerWidth);
    const h = Math.max(1, innerHeight);
    const dpr = devicePixelRatio || 1;
    gl.setPixelRatio(Math.min(dpr, [2, 1.5, 1][quality.level]));
    gl.setSize(w, h, false);
    hud.resize(w, h, Math.min(dpr, 2));
    eye.resize(w / h);
  }

  // プレイヤーが装備しているエモートと、あおり1回のポイント
  let mine = { taunt: 'tongue', express: 'wave', pay: 0, stunt: 1 }; // stunt: ギミック技1点あたりのポイント
  const say = (id, emote, left) => bubbles.set(id, { text: emoteOf(emote).line[LANG], left });

  const float = (str, a, color, lift) => floats.push({ str, id: a.id, color, lift, age: 0, life: 1.3 });

  // 固有犯則の見せ場：技の名前をキャラの色で出し、技ごとの粒を散らす
  function showOff(a, kind) {
    const special = kind === CHARACTERS[a.id].signature || kind === 'slide2' || (kind === 'slide' && a.again > 0);
    if (!special) return;
    float(foulName(kind === 'slide' ? 'double' : kind), a, PERSONA[a.id].color, 26);
    if (kind === 'burrow') effects.chips(a.x, a.y, 'dirt', 18, a.z);
    if (kind === 'slide' || kind === 'slide2') effects.chips(a.x, a.y, 'streak', kind === 'slide2' ? 16 : 8, a.z, a.face);
    if (kind === 'slide2') effects.burst(a.x, a.y, a.z);
    if (kind === 'decoy') { effects.splash(a.x, a.y, 'leaf', 20); effects.dust(a.x, a.y, 16, 1.2, a.z); }
    if (kind === 'roll') effects.chips(a.x, a.y, 'spark', 14, a.z);
    if (kind === 'cloud') effects.chips(a.x, a.y, 'stink', 16, a.z);
    if (kind === 'bark') { props.wave(a.x, a.y, FOULS.bark.range); effects.chips(a.x, a.y, 'shout', 26, a.z); }
    if (kind === 'feint') effects.burst(a.x + a.face.x * 30, a.y + a.face.y * 30, a.z);
    if (kind === 'dive') effects.chips(a.x, a.y, 'feather', 12, a.z);
    if (FLAIR[kind] && kind !== 'burrow') pose(a.id, kind);
  }
  const pose = (id, kind) => { [actor(id).flair, actor(id).flairLeft] = FLAIR[kind]; };

  // ロジックで起きたことを演出と音に変える
  function react(world) {
    const by = (id) => world.actors.find((a) => a.id === id);
    for (const e of world.events) {
      const a = by(e.id);
      if (e.type === 'start') { SFX.start(); banner = { str: T.go[world.mode], left: 0.9 }; }
      if (e.type === 'foul') {
        actor(e.id).sly = SLY_TIME;
        SFX[e.kind]();
        showOff(a, e.kind);
        if (e.kind === 'sand') effects.sand(a.x, a.y, a.face);
        else if (e.kind === 'lure') {
          props.wave(a.x, a.y, FOULS.lure.range);
          bubbles.set(a.id, { text: T.help, left: 1.6 });
        } else if (e.kind === 'taunt') say(a.id, mine.taunt, 1.2);
        else if (e.kind !== 'punch' && e.kind !== 'reach') effects.dust(a.x, a.y, 8, 1, a.z);
      }
      if (e.type === 'hit') {
        const t = by(e.targetId);
        if (t && e.kind !== 'lure') {
          SFX.hit();
          jolt(actor(t.id), 0.2);
          effects.burst(t.x, t.y, t.z);
          effects.dust(t.x, t.y, 6, 1, t.z);
        }
        if (Math.random() < 0.35 && !a.isPlayer) bubbles.set(a.id, { text: T.lines[a.id], left: 1.6 });
      }
      if (e.type === 'spill') { SFX.spill(); if (e.id === e.owner) float(T.spill, a, '#fff', 24); }
      if (e.type === 'pickup') SFX.pickup();
      if (e.type === 'plop') { SFX.plop(); effects.dust(e.x, e.y, e.kind === 'eraser' ? 22 : 5, e.kind === 'eraser' ? 1.3 : 0.6, surfaceAt(world.stage, e.x, e.y).z); }
      if (e.type === 'fallen') { SFX.lose(); banner = { str: T.fallen, left: 2.4 }; eye.reset(a, { x: a.x, y: a.y + 100 }); }
      if (e.type === 'seize') { if (!a.isPlayer) bubbles.set(a.id, { text: T.struggling, left: 1.2 }); float(T.seized, a, '#ffc93d'); }
      if (e.type === 'unhand') { SFX.wriggle(); bubbles.delete(a.id); float(T.wriggled, a, '#8ff0ac', 24); }
      if (e.type === 'shield') { actor(a.id).sly = SLY_TIME; SFX.shield(); float(T.shield, a, '#ffe14d', 24); }
      if (e.type === 'trick' && a.isPlayer) {
        if (e.paid) SFX.coin();
        float(e.paid ? T.trick(T.tricks[e.kind], Math.round(e.paid * mine.stunt)) : T.trickMax, a, e.paid ? '#ffe14d' : '#fff', 48);
      }
      if (e.type === 'unseen' && a.isPlayer) float(T.unseen, a, '#b8f5c0');
      if (e.type === 'emote') say(a.id, mine.express, 1.8);
      if (e.type === 'taunt') {
        if (e.paid) { SFX.coin(); float(T.taunted(mine.pay), a, '#ffe14d', 24); } else float(T.tauntMax, a, '#fff', 24);
      }
      if (e.type === 'land') jolt(actor(a.id), 0.35);
      if (e.type === 'land') { // 地中から出た、または急降下から着地した
        effects.dust(a.x, a.y, 20, 1.5);
        if (a.id === 'dogu') {
          pose(a.id, 'burrow');
          effects.chips(a.x, a.y, 'dirt', 26);
        } else effects.chips(a.x, a.y, 'feather', 10);
      }
      if (e.type === 'jump') SFX.jump(a.isPlayer);
      if (e.type === 'landed') { jolt(actor(a.id), 0.12); effects.dust(a.x, a.y, 5, 0.7, a.z); }
      if (e.type === 'rustle') { SFX.rustle(a.isPlayer); effects.splash(a.x, a.y, 'leaf'); }
      if (e.type === 'chute') SFX.chute(a.isPlayer);
      if (e.type === 'fling') { SFX.fling(); if (e.wet) effects.splash(a.x, a.y, 'water', 22); else effects.burst(a.x, a.y); }
      if (e.type === 'gush') SFX.gush();
      if (e.type === 'blow') SFX.blow();
      if (e.type === 'drift' && !e.wet) effects.dust(a.x, a.y, 5, 0.8, a.z);
      if (e.type === 'spring') { SFX.spring(a.isPlayer); effects.dust(a.x, a.y, 8, 1); }
      if (e.type === 'wade') { SFX.wade(a.isPlayer); effects.splash(a.x, a.y, 'water', 8); }
      if (e.type === 'dunk') { SFX.crash(); effects.splash(a.x, a.y, 'water', 24); float(T.dunk, a, '#a8e4ff'); }
      if (e.type === 'slip') { SFX.slip(); effects.splash(a.x, a.y, 'water', 16); float(T.slip, a, '#a8e4ff'); }
      if (e.type === 'drop') { jolt(actor(a.id), 0.45); SFX.crash(); effects.dust(a.x, a.y, 18, 1.6, a.z); float(T.drop, a, '#ffc93d'); }
      if (e.type === 'grab') { SFX.grab(); if (!a.isPlayer) bubbles.set(a.id, { text: T.struggling, left: 1.2 }); }
      if (e.type === 'wriggle') { actor(a.id).sly = SLY_TIME; SFX.wriggle(); bubbles.delete(a.id); float(T.wriggled, a, '#8ff0ac', 24); }
      if (e.type === 'rescue') { bubbles.delete(a.id); float(T.rescued, a, '#8ff0ac', 24); }
      if (e.type === 'rumor') float(T.rumor(e.amount), a, '#ffc93d');
      if (e.type === 'crash') { jolt(actor(a.id), 0.45); SFX.crash(); effects.dust(a.x, a.y, 14, 1.4); }
      if (e.type === 'witness') { actor('hoo').mad = 1.6; SFX.witness(); float(T.seen(e.amount), a, '#ffd84d'); }
      if (e.type === 'mark' || e.type === 'penalty') bubbles.set('hoo', { text: T.saw, left: 1.8 });
      if (e.type === 'penalty') { SFX.penalty(); float(T.penalty, a, '#ff7b6b', 24); }
      if (e.type === 'tag') {
        SFX.tag();
        jolt(actor(a.id), 0.3);
        bubbles.set(a.id, { text: T.caughtLines[a.id], left: 2 });
        effects.burst(e.x, e.y, e.z);
        if (world.mode === 'oni') banner = { str: T.left(world.actors.filter((o) => o.role === 'runner').length), left: 1.1 };
        else if (!a.isPlayer) banner = { str: T.itIs(T.names[a.id]), left: 1.3 };
      }
      if (e.type === 'over') {
        SFX[e.outcome === 'escaped' || e.outcome === 'sweep' ? 'win' : e.outcome === 'caught' ? 'start' : 'lose'](); // 捕まった音は、捕まった時に鳴らしてある
        // せりふは自分だけ（全員が話すと、吹き出しが重なって読めない）
        const me = world.actors.find((o) => o.isPlayer);
        if (verdict(world, me) === 'win') bubbles.set(me.id, { text: T.winLines[me.id], left: 2 });
      }
    }
  }

  const TO_CAMERA = { x: 0, y: 1 };

  // 決着がついたときの、そのキャラの勝ち負け。win / lose / null（決着前、またはどちらでもない）
  function verdict(world, a) {
    if (!world.result || a.role === 'out') return null;
    const { outcome } = world.result;
    if (outcome === 'caught') return a.role === 'oni' ? 'win' : a.isPlayer ? 'lose' : null;
    return (a.role === 'oni') === (outcome === 'sweep') ? 'win' : 'lose';
  }

  // 表情。スタンと転倒の目は animate 側で優先される
  function moodOf(world, a, oni) {
    const ch = actor(a.id);
    const end = verdict(world, a);
    if (end === 'win') return 'happy';
    if (a.role === 'out' && ch.sly > 0) return 'foul';
    if (end === 'lose' || a.role === 'out') return PERSONA[a.id].loseMood;
    if (ch.sly > 0) return 'foul';
    if (a.lock?.kind === 'grab' || a.seizing) return 'foul';
    if (a.lock?.kind === 'held' || a.lock?.kind === 'seized') return 'scared';
    if (world.referee.markedId === a.id) return 'scared';
    return a !== oni && !oni.lock && Math.hypot(a.x - oni.x, a.y - oni.y) < FEAR && !concealed(a) ? 'scared' : 'normal';
  }
  // 足元の輪は、跳んでいる間も着地する面に残す
  const floorOf = (world, a) => surfaceAt(world.stage, a.x, a.y, a.z).z;
  function poseAll(world, dt) {
    const oni = world.actors.find((a) => a.role === 'oni');
    for (const ch of cast.values()) {
      if (ch.sly > 0) ch.sly -= dt;
      if (ch.flairLeft > 0) ch.flairLeft -= dt;
    }
    for (const a of world.actors) {
      const lock = a.lock?.kind === 'seized' ? 'held' : a.lock?.kind ?? (a.seizing ? 'grab' : null); // 掴みの姿は、タッチのときと同じ
      const g = lock === 'penalty' ? null : a.gesture;
      const out = a.role === 'out';
      const end = verdict(world, a);
      const emote = end || out || lock ? null : a.motion?.kind === 'taunt' ? mine.taunt : a.emote > 0 ? mine.express : null;
      const flair = actor(a.id).flairLeft > 0 && !a.air ? actor(a.id).flair : null;
      actor(a.id).floor = out ? 0 : floorOf(world, a);
      if (actor(a.id).worn) actor(a.id).worn.visible = !a.bare;
      const throwing = g?.kind === 'lob' || g?.kind === 'pitch';
      // 捕まったAIは、投げるとき以外は奥の柵の外に座っている。プレイヤーは立って歩ける
      const outside = lock ?? (throwing ? 'hurl' : a.isPlayer ? null : 'out');
      animate(actor(a.id), {
        x: a.x, y: a.y, z: end ? floorOf(world, a) : a.z,
        face: out && !a.isPlayer && !throwing ? TO_CAMERA : g?.face ?? a.face,
        moving: a.moving && !end, dashing: a.dashing,
        emote,
        act: emote ? 'emote' : out ? outside : end ?? (a.motion ? a.motion.kind : g && lock !== 'fall' && lock !== 'stun' && lock !== 'held' ? (throwing ? 'hurl' : g.kind) : lock ?? (a.climbing ? 'climb' : a.air ? 'jump' : flair)),
        punch: g && (g.kind === 'punch' || g.kind === 'reach') ? g.left / TUNE.gestureTime : 0,
        reach: g?.kind === 'reach' ? g.length ?? FOULS.reach.range : 62,
        oni: a.role === 'oni', wobble: a.wobble > 0 && !out, mood: emote ? EMOTE_POSES[emote].mood : moodOf(world, a, oni),
      }, dt);
      if (dt > 0 && !out) {
        if (a.motion && a.motion.kind !== 'dive' && a.motion.kind !== 'chute' && a.motion.kind !== 'taunt' && !a.air && Math.random() < 0.6) effects[a.zone === 'puddle' ? 'splash' : 'dust'](a.x, a.y, ...(a.zone === 'puddle' ? ['water', 1] : [1, 0.4, a.z]));
        const trail = { burrow: 'dirt', roll: 'spark', dive: 'feather', slide2: 'streak', slide: a.id === 'pyoko' ? 'streak' : null }[a.motion?.kind];
        if (trail && Math.random() < 0.7) effects.chips(a.x, a.y, trail, 1, a.z, trail === 'streak' ? a.face : null);
        if (a.blind > 0 && Math.random() < 0.25) effects.sand(a.x, a.y, { x: 0, y: 0 }, 1);
      }
    }
    // 葉っぱ人形：タヌケルそっくりで、大きな葉っぱが目印
    for (const [id, ch] of cast) if (id.startsWith('decoy')) ch.root.visible = false;
    props.update(world, dt, (id) => trinketOf(looks[id]));
    for (const d of fakes) if (!world.decoys.includes(d)) { effects.splash(d.x, d.y, 'leaf', 16); effects.dust(d.x, d.y, 14, 1.1, d.z); } // 時間切れで、どろんと消える
    fakes = [...world.decoys];
    world.decoys.forEach((d, i) => {
      const ch = actor(`decoy${i}`, d.owner);
      if (ch.worn) ch.worn.visible = !world.actors.find((a) => a.id === d.owner).bare;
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

  // メニュー：選んでいるキャラ1体を、その画面の「場所」に大きく立たせる
  const relay = createRelay(); // キャラの入れ替わり（走り去りと走り込み）
  let scenePose = null; // 決着の後：'win' か 'lose' の仕草を見せ続ける
  let sceneStage = SCHOOLYARD;
  const JAB = 7; // 手前のキャラがパンチを見せる周期（秒）
  let hero = 'pyoko';
  let onTitle = false; // タイトル（と設定）では全員集合の場面、ほかのメニューでは1体だけ
  let quiet = false; // 設定を読んでいる間は、悪だくみの場面を飛ばす
  let demo = null; // ショップで試しに見せているエモート
  let box = null; // キャラを収める窓（画面の中の位置）
  let place = null; // いる場所（places.js）。null ならステージの中
  let dressing = false; // カスタマイズ画面では、ゆっくり回して全身を見せる
  let clock = 0;
  let cheer = 0;
  // 悪だくみの間だけ、背景を赤黒く沈めて、手前のキャラを浮かび上がらせる
  const calmMedia = matchMedia('(prefers-reduced-motion: reduce)');
  const DAY = { fog: new THREE.Color('#cfe8ec'), back: new THREE.Color('#a9c8ff'), sky: new THREE.Color('#ffffff') };
  const DUSK = { fog: new THREE.Color('#4a0f33'), back: new THREE.Color('#ff3b52'), sky: new THREE.Color('#6b1238') };
  let gloom = 0;
  function setGloom(k) {
    if (k === gloom) return;
    gloom = k;
    scene.fog.color.lerpColors(DAY.fog, DUSK.fog, k);
    light.back.color.lerpColors(DAY.back, DUSK.back, k);
    light.setGloom(k);
    for (const m of ground.sky ?? []) m.color.lerpColors(DAY.sky, DUSK.sky, k);
  }
  // hold: 舞台転換の間。手前のキャラだけが動き、ほかの全員は、書き割りの絵と同じ姿で待つ
  function poseTitle(dt, hold = false) {
    for (const [id, ch] of cast) ch.root.visible = !id.startsWith('decoy');
    const was = clock;
    if (!hold) clock += dt;
    if (quiet && clock % LOOP > AWAY) clock = 0;
    cheer = Math.max(0, cheer - dt);
    const now = beat(clock);
    const still = calmMedia.matches;
    const drift = still ? 0 : Math.sin(clock * 0.35);
    const all = titleCast(clock, { camera: HERO.x - 40 });
    [hero, ...CHARACTER_IDS.filter((id) => id !== hero), 'hoo'].forEach((id, i) => {
      actor(id).floor = all[i].z;
      if (hold && i) { animate(actor(id), all[i], 0); return; }
      animate(actor(id), i === 0 && hop > 0 ? { ...all[0], act: 'jump', punch: 0, mood: 'happy' } : i === 0 && cheer > 0 ? { ...all[0], act: 'win', punch: 0, mood: 'happy' } : all[i], dt);
      if (dt > 0 && all[i].dashing && Math.random() < 0.3) effects.dust(all[i].x, all[i].y, 1, 0.4);
    });
    const at = impact(was, clock);
    if (at && !hold) effects.burst(at.x, at.y);
    if (dt > 0 && !still && !hold && Math.random() < 0.05) effects.splash(HERO.x - 200 + Math.random() * 400, HERO.y - 60 - Math.random() * 160, 'leaf', 1);
    ground.front.visible = false;
    setGloom(now.bad);
    const distance = eye.title(HERO.x, HERO.y - 24, { push: still ? 0 : now.bad, shake: still ? 0 : now.hit, drift });
    // 手前の4体は霞まず、その奥から沈む
    scene.fog.near = 900 * ((distance + 48) / 900) ** now.bad;
    scene.fog.far = 9000 * ((distance + 540) / 9000) ** now.bad;
  }
  function poseHome(dt, hold = false) {
    props.hide();
    for (const ch of cast.values()) if (ch.worn) ch.worn.visible = true;
    if (onTitle) {
      poseTitle(dt, hold);
      return;
    }
    const [x0, y0] = sceneStage.show;
    ground.front.visible = false;
    scene.fog.far = 9000;
    const z = PLACES[place]?.lift ?? 0;
    const runners = relay.step(dt, eye.home(x0, y0, box, z));
    for (const ch of cast.values()) ch.root.visible = false;
    const own = runners.find((r) => r.id === hero);
    for (const r of runners) {
      actor(r.id).floor = z;
      if (r.home) continue;
      animate(actor(r.id), { x: x0 + r.x, y: y0 + r.y, z, face: r.face, moving: r.run > 0.12, dashing: r.run > 0.5, act: null, pace: 1 + r.run * 0.5, mood: r.leaving ? 'normal' : 'happy' }, dt);
      if (dt > 0 && r.run > 0.5 && Math.random() < 0.3) effects.dust(x0 + r.x, y0 + r.y, 1, 0.4);
    }
    if (!own.home) { clock = 0; return; } // 仕草と喜ぶ動きは、着いてから始める
    const [x, y] = [x0, y0 + own.y];
    clock += dt;
    cheer = Math.max(0, cheer - dt);
    if (scenePose) {
      if (dt > 0 && !hold && z && scenePose === 'win' && Math.random() < 0.35) effects.chips(x + (Math.random() - 0.5) * 190, y - 10 + Math.random() * 40, 'confetti', 1); // 紙ふぶき
      animate(actor(hero), { x, y, z, face: { x: 0.12, y: 1 }, moving: false, dashing: false, act: scenePose, mood: scenePose === 'win' ? 'happy' : PERSONA[hero].loseMood }, dt);
      return;
    }
    const t = clock % JAB;
    const jab = !dressing && !demo && t > JAB - 1.2; // 悪い顔 → パンチ → 笑顔
    const punch = jab ? Math.max(0, 1 - Math.max(0, t - JAB + 0.6) / 0.4) : 0;
    const a = Math.PI / 2 + (demo ? -0.1 : dressing ? Math.sin(clock * 0.8) * 1.15 : 0.12 + Math.sin(clock * 0.5) * 0.22);
    animate(actor(hero), {
      x, y, face: { x: Math.cos(a), y: Math.sin(a) }, moving: false, dashing: false, idle: true, emote: demo,
      act: hop > 0 ? 'jump' : demo && cheer <= 0 ? 'emote' : cheer > 0 ? 'win' : jab && t > JAB - 0.6 && punch > 0 ? 'punch' : null, punch: t > JAB - 0.6 ? punch : 0,
      mood: demo && cheer <= 0 ? EMOTE_POSES[demo].mood : cheer > 0 || (!dressing && clock > JAB && t < 1.4) ? 'happy' : jab ? 'foul' : 'normal',
    }, dt);
  }

  // ---- 舞台転換（画面の側は shift.js、段取りは stagehands.js）。景色を書き割りの絵に写し、小さな動物たちが押して入れ替える
  let turned = 0; // 画面が替わった。次のコマで、替わる前と後の景色を写す。値は進む向き
  let drawn = null; // 直前に描いたメニューの場面
  let hop = 0; // 手前のキャラが、足元を通る書き割りの継ぎ目を跳び越す高さ（0〜1）
  let stoodAt = null; // 手前のキャラの、転換の前の立ち位置と大きさ（画面の画素）
  let pushedTo = null; // 書き割りを押す係の位置
  // 足元の丸い影を、いま見えているキャラの下に置く
  const dots = (keep = () => true) => light.ground([...cast].filter((e) => e[1].root.visible && keep(e)).map(([, { root: { position: p }, floor = 0 }]) => [p.x, floor, p.z, p.y - floor]));
  const sceneKey = () => (onTitle ? 'title' : `${place}/${sceneStage.id}/${box ? [box.x, box.y, box.w, box.h].map((n) => n.toFixed(2)) : ''}`);
  const snap = () => { gl.render(scene, camera); return view; };
  // 光のほかを、keep に入る物だけ残して隠す。返す関数で元に戻る
  function only(keep) {
    const hidden = scene.children.filter((o) => o.visible && !o.isLight && !keep.includes(o));
    for (const o of hidden) o.visible = false;
    return () => { for (const o of hidden) o.visible = true; };
  }
  const without = (list) => {
    const shown = list.filter((o) => o.visible);
    for (const o of shown) o.visible = false;
    return () => { for (const o of shown) o.visible = true; };
  };
  // 手前のキャラの足元の位置と、背丈（画面の画素）
  function standing() {
    const [foot, top] = [project(hero, 0), project(hero, 60)];
    return { x: foot.x * innerWidth, y: foot.y * innerHeight, tall: (foot.y - top.y) * innerHeight };
  }
  // 替わる前の景色を写す。前のコマの並びがまだ残っているうちに呼ぶ
  function shootOld() {
    if (flats.moving || !drawn || drawn.key === sceneKey()) return;
    useStage(drawn.stage);
    const back = without([effects.group, ...(drawn.titled ? [actor(drawn.hero).root] : [...cast.values()].map((ch) => ch.root))]);
    dots();
    flats.first(drawn.key, snap());
    back();
  }
  // 替わった後の景色を写す。タイトルの全員は、動き出しの姿まで先に進めておく
  function shootNew() {
    const key = sceneKey();
    if (!flats.moving) return;
    if (onTitle) for (let i = 0; i < 10; i++) for (const id of cast.keys()) if (id !== hero) settle(id);
    const back = without([effects.group, actor(hero).root]);
    dots();
    flats.push(key, turned, snap());
    back();
    stoodAt = drawn?.at ?? null;
  }
  const settle = (id) => {
    const i = [hero, ...CHARACTER_IDS.filter((c) => c !== hero), 'hoo'].indexOf(id);
    if (i > 0) animate(actor(id), titleCast(clock, { camera: HERO.x - 40 })[i], 0.05);
  };
  // 転換の間、手前のキャラを前の立ち位置から次の立ち位置へ、ひと跳びで移す
  function slideHero() {
    camera.clearViewOffset();
    const to = standing();
    if (!flats.moving) return to;
    const k = Math.min(1, Math.max(0, (flats.k - 0.15) / 0.7));
    const e = k * k * (3 - 2 * k);
    const at = stoodAt ?? to;
    const now = { x: at.x + (to.x - at.x) * e, y: at.y + (to.y - at.y) * e - Math.sin(k * Math.PI) * to.tall * 0.42, tall: at.tall + (to.tall - at.tall) * e };
    hop = k > 0 && k < 1 ? 1 : 0;
    const zoom = now.tall / to.tall;
    camera.setViewOffset(innerWidth, innerHeight, to.x - now.x / zoom, to.y - now.y / zoom, innerWidth / zoom, innerHeight / zoom);
    return now;
  }

  // 運び手。本人たちとは別の、小さな控えの姿。初めての転換の前に、手の空いたときに作っておく
  const crew = new Map();
  const crewEye = new THREE.OrthographicCamera(0, 1, 1, 0, 1, 1600);
  crewEye.position.set(0, 0, 700);
  const shade = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, fog: false });
  function hire(id) {
    if (!crew.has(id)) {
      const ch = createCharacter(id);
      for (const m of ch.fringe) m.visible = false; // 小さいので、毛の房は植えない
      ch.shade = new THREE.Mesh(new THREE.PlaneGeometry(58, 13), shade);
      ch.root.visible = ch.shade.visible = false;
      crew.set(id, ch);
      scene.add(ch.root, ch.shade);
    }
    return crew.get(id);
  }
  // hands: 運び手の姿（shift.js の update） / pusher: 書き割りを押す係 / floor: 床の高さ（画面の画素）
  function drawCrew({ hands, pusher, size, floor, dt }) {
    const list = [...hands];
    const { seam, dir, moving } = flats;
    if (moving && seam !== null) pushedTo = { x: seam + dir * size * 0.42, dir, t: (pushedTo?.t ?? 0) + dt };
    else if (pushedTo) Object.assign(pushedTo, { x: pushedTo.x - pushedTo.dir * dt * size * 9, t: pushedTo.t + dt, done: true });
    if (pushedTo) {
      if (pushedTo.x < -size || pushedTo.x > innerWidth + size) pushedTo = pushedTo.done ? null : pushedTo;
      if (pushedTo) for (const id of pusher) list.push({ id, x: pushedTo.x, z: 0, face: { x: -pushedTo.dir, y: 0.35 }, act: pushedTo.done ? null : 'grab', moving: true, dashing: true, stride: pushedTo.t * 34, mood: 'foul' });
    }
    if (!list.length) return;
    const unit = size / 58; // 1単位が画面の何画素か
    Object.assign(crewEye, { right: innerWidth / unit, top: innerHeight / unit });
    crewEye.updateProjectionMatrix();
    const roots = [];
    const back = only([]); // 姿勢を付けると運び手が見える状態になるので、先に隠す物を決める
    for (const { id, x, z, stride, ...pose } of list) {
      const ch = hire(id);
      const [px, py] = [x / unit, (innerHeight - floor + z) / unit];
      ch.stride = stride;
      animate(ch, { ...pose, x: px, y: 0, z: py }, dt);
      ch.shade.position.set(px, (innerHeight - floor) / unit, -60);
      roots.push(ch.root, ch.shade);
    }
    for (const o of roots) o.visible = true;
    const { fog } = scene;
    scene.fog = null;
    gl.autoClear = false;
    gl.shadowMap.autoUpdate = false; // 影は、手前のキャラを描いたときの物のまま
    gl.clearDepth();
    gl.render(scene, crewEye);
    gl.shadowMap.autoUpdate = gl.autoClear = true;
    scene.fog = fog;
    for (const o of roots) o.visible = false;
    back();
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

  let shown = null; // 最後に描いた内容
  let stained = false; // 顔写真や見取り図の撮影で、場面が動かされたままか
  // show: 舞台転換の途中の、運び手の姿など（drawCrew に渡す内容）。転換していなければ null
  function render(world, dt, overlay = true, raw = dt, show = null) {
    refit();
    shown = [world, overlay];
    stained = false;
    if (overlay) watchSpeed(raw);
    if (overlay || !show) { flats.clear(); turned = 0; pushedTo = null; }
    camera.clearViewOffset();
    hop = 0;
    if (turned) shootOld();
    else if (flats.moving) flats.update(show.dt);
    cone.group.visible = meRing.visible = oniRing.visible = overlay;
    useStage(overlay ? world.stage : sceneStage);
    const titled = onTitle && !overlay;
    const at = overlay || titled ? null : place;
    places.show(titled ? 'stall' : at, titled ? TITLE_STALL : { x: sceneStage.show[0], z: sceneStage.show[1] });
    ground.group.visible = !at || !PLACES[at].inside;
    for (const { o, group: g } of ground.obstacles) if (CLEARED.has(o.kind)) g.visible = !titled && (!at || at === 'podium');
    if (ground.rail) ground.rail.visible = overlay; // メニューでは、手前の柵で足元を隠さない
    if (!titled) {
      setGloom(0);
      scene.fog.near = 900;
    }
    if (overlay) {
      for (const [id, ch] of cast) ch.root.visible = id === 'hoo' || world.actors.some((a) => a.id === id); // 今回出ていない仲間は隠す
      const me = poseAll(world, dt);
      cone.update(world);
      ground.front.visible = true;
      scene.fog.far = 2900;
      eye.follow(me, dt);
      if (ground.rear) ground.rear.visible = camera.position.z > ground.rear.userData.z;
      ground.update([me], camera, dt, world);
    } else {
      if (flats.moving) hop = flats.k > 0.15 && flats.k < 0.85 ? 1 : 0;
      poseHome(dt, flats.moving);
      if (ground.rear) ground.rear.visible = true;
      ground.update([], camera, dt);
    }
    effects.update(dt);
    if (overlay) light.field();
    else if (titled) light.focus(HERO.x, HERO.y - 90, 330);
    else light.focus(sceneStage.show[0], sceneStage.show[1] - 60, 230);
    if (turned && !overlay) shootNew();
    turned = 0;
    dots(overlay || !flats.moving ? undefined : ([id]) => id === hero);
    if (overlay) drawn = null;
    else drawn = { key: sceneKey(), titled, hero, stage: sceneStage, at: slideHero() };
    const back = flats.moving ? only([actor(hero).root, light.blobs]) : null;
    gl.render(scene, camera);
    back?.();
    if (show) drawCrew(show);

    hud.clear();
    floats = floats.filter((f) => (f.age += dt) < f.life);
    for (const [id, q] of bubbles) if ((q.left -= dt) <= 0) bubbles.delete(id);
    if (banner) banner.left -= dt;
    if (titled && gloom > 0 && !flats.moving) hud.rays(gloom, project(hero, 40), calmMedia.matches ? 0 : clock);
    if (overlay) hud.draw(world, project, bearing, { floats, bubbles, banner });
  }

  // いま映っている画面を1枚の canvas に写す（画面の切り替え用。scenes.js）
  function shoot() {
    if (stained || flats.moving) render(shown[0], 0, shown[1], 1); // 書き割りを運んでいる途中なら、据えた後の景色に直してから
    else gl.render(scene, camera);
    const out = document.createElement('canvas');
    out.width = Math.min(view.width, quality.level ? 1120 : 1600);
    out.height = Math.round((out.width * view.height) / view.width);
    const c = out.getContext('2d');
    for (const from of [view, hudCanvas]) c.drawImage(from, 0, 0, out.width, out.height);
    return out;
  }

  // キャラの顔写真を1枚の canvas に描く（選択画面用）。more と time は、動きを確かめるときに使う
  function portrait(id, { size = 220, act = null, mood = act === 'win' ? 'happy' : act ? PERSONA[id].loseMood : 'normal', more = {}, time = 1 } = {}) {
    refit([id]);
    stained = true;
    const others = scene.children.filter((o) => o.visible && !o.isLight && o !== actor(id).root);
    for (const o of others) o.visible = false;
    const lying = act === 'lose' && (id === 'dogu' || id === 'hariki' || id === 'wafuru');
    const [bg, ch, cam] = [scene.background, actor(id), new THREE.PerspectiveCamera(20, 1, 10, 900)];
    scene.background = null;
    if (act) ch.t = 0.81; // いつ撮っても、同じ見せ場になるように
    for (let i = 0; i < time * 20; i++) animate(ch, { x: SCHOOLYARD.show[0], y: SCHOOLYARD.show[1], face: lying ? { x: 1, y: 0.25 } : { x: 0.2, y: 1 }, moving: false, dashing: false, act, mood, ...more }, 0.05);
    ch.root.visible = true;
    if (ch.worn) ch.worn.visible = true;
    cam.position.set(SCHOOLYARD.show[0], act ? 72 : 66, SCHOOLYARD.show[1] + (act ? 310 : 288));
    cam.lookAt(SCHOOLYARD.show[0], lying ? 20 : 41, SCHOOLYARD.show[1]);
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

  // ステージ選択の見取り図：遊ぶときと同じ景色を、上から撮る。
  // 少しだけ南へ傾けて壁や幹を見せ、傾きで縮む分は縦に伸ばすので、地面の上の配置は真上から見た図と同じになる
  function stageShot(next, w, h) {
    stained = true;
    useStage(next);
    const others = scene.children.filter((o) => o.visible && !o.isLight && o !== ground.group);
    for (const o of others) o.visible = false;
    setGloom(0);
    const { x, y, w: wide, h: deep } = mapFrame(next.bounds);
    const [cx, cz, s] = [x + wide / 2, y + deep / 2, Math.sin(MAP_TILT)];
    const cam = new THREE.OrthographicCamera(-wide / 2, wide / 2, (deep / 2) * s, (-deep / 2) * s, 10, 2400);
    cam.position.set(cx, 1200 * s, cz + 1200 * Math.cos(MAP_TILT));
    cam.lookAt(cx, 0, cz);
    const { near, far } = scene.fog;
    [scene.fog.near, scene.fog.far] = [8000, 9000];
    ground.group.visible = true;
    ground.front.visible = false;
    if (ground.roof) ground.roof.visible = false;
    if (ground.rear) ground.rear.visible = true;
    if (ground.rail) ground.rail.visible = true;
    for (const { group: g } of ground.obstacles) g.visible = true;
    ground.update([], cam, 1, { actors: [], clock: 0, stage: { gushing: false, blowing: true } }); // 突風は吹いているところを写す
    light.field();
    const fine = quality.level ? 1 : 2; // 倍の細かさで描いて縮め、細い線をなめらかにする
    gl.setPixelRatio(1);
    gl.setSize(w * fine, h * fine, false);
    gl.render(scene, cam);
    const out = document.createElement('canvas');
    [out.width, out.height] = [w, h];
    const c = out.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(view, 0, 0, w, h);
    if (ground.roof) ground.roof.visible = true;
    [scene.fog.near, scene.fog.far] = [near, far];
    for (const o of others) o.visible = true;
    resize();
    return out;
  }

  addEventListener('resize', () => { resize(); flats.clear(); });
  setQuality(forced ?? (matchMedia('(pointer: coarse)').matches ? 1 : 0)); // スマホとタブレットは1段下げて始める
  return {
    render, react, portrait, stageShot, shoot,
    dress(next) { looks = next; },
    useEmotes(next) { mine = next; },
    // ホーム画面で手前に映すキャラ
    // emote: そのエモートを続ける / title: 全員集合の場面にする / calm: その間、悪い顔の場面を出さない
    // way: 別のキャラに替わるときの向き（1なら次へ、-1なら前へ。0なら並び順で決める）
    // window: キャラを収める画面の中の窓（camera.js の home の box） / place: いる場所（places.js）
    showHero(id, { turning = false, act = null, stage: at = SCHOOLYARD, title = false, calm = false, emote = null, window = null, place: where = null, way = 0 } = {}) {
      const next = where && where !== 'podium' ? SCHOOLYARD : at;
      // 同じ場所で別のキャラに替わるときだけ、走って入れ替わる。場所ごと変わるときは、画面の切り替えに任せる
      const moved = title || onTitle || act || scenePose || where !== place || next !== sceneStage;
      if (moved || calmMedia.matches) relay.stand(id);
      else if (id !== hero) relay.call(id, way || CHARACTER_IDS.indexOf(id) - CHARACTER_IDS.indexOf(hero));
      if (title !== onTitle || (!title && (hero !== id || dressing !== turning))) clock = title ? START : 0;
      [hero, dressing, scenePose, sceneStage, onTitle, quiet, demo, box, place] = [id, turning, act, next, title, calm, emote, window, where];
    },
    // 画面の大きさが変わったとき、窓の位置だけを直す
    reframe(next) { if (box) box = next; },
    // 悪だくみの最中か（ロゴの顔を合わせるため）
    get sly() { return onTitle && beat(clock).bad > 0.5; },
    cheer() { cheer = 1.2; },
    // メニューの画面が替わった。dir: 進む向き（1: 次へ、-1: 前へ）
    shift(dir) { turned = dir; },
    get shifting() { return flats.moving; },
    // 運び手を1体ずつ用意する。まだ残っていれば true
    prepare() { const id = [...CHARACTER_IDS, 'hoo'].find((c) => !crew.has(c)); if (id) hire(id); return Boolean(id); },
    heading: eye.heading,
    turn: eye.turn,
    // ラウンドの始まり：プレイヤーの背後から鬼（自分が鬼なら場の中央）の方を見る
    reset(world) {
      const me = world.actors.find((a) => a.isPlayer);
      const oni = world.actors.find((a) => a.role === 'oni');
      eye.reset(me, me === oni ? { x: b.x + b.w / 2, y: b.y + b.h - 60 } : oni);
      for (const ch of cast.values()) ch.sly = ch.mad = ch.flairLeft = 0;
      fakes = []; floats = []; bubbles = new Map(); banner = null; effects.reset(); props.reset(); actor('decoy0', 'tanukeru').root.visible = false;
    },
    info: () => ({ level: quality.level, calls: gl.info.render.calls, triangles: gl.info.render.triangles, geometries: gl.info.memory.geometries, textures: gl.info.memory.textures }),
    debug: { cast, camera, scene, TUNE, seek: (t) => { clock = t; } },
  };
}
