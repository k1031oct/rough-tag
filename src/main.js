import { createWorld, getPlayer, step, STEP } from './logic/world.js';
import { createRenderer } from './view/renderer.js';
import { createInput } from './view/input.js';
import { unlockAudio } from './view/audio.js';
import { requestAdBreak } from './view/platform.js';
import { sprite } from './view/sprites.js';
import { LANG, T } from './view/strings.js';

const $ = (s) => document.querySelector(s);
const touch = matchMedia('(pointer: coarse)').matches;
document.documentElement.lang = LANG;
document.title = `${T.title} / ${T.subtitle}`;
document.body.classList.toggle('touch', touch);
for (const el of document.querySelectorAll('[data-t]')) el.textContent = T[el.dataset.t];
for (const el of document.querySelectorAll('[data-key]')) {
  if (touch) el.textContent = el.dataset.touch;
}

const renderer = createRenderer($('#game'));
const input = createInput($('#touch'));
let world = createWorld({ seed: 5 }); // タイトルの背景用
let state = 'title'; // title | play | pause | result
let last = 0;
let owed = 0;

function show(next) {
  state = next;
  document.body.dataset.state = next;
  input.enable(next === 'play');
  $(`#${next} button`)?.focus({ preventScroll: true });
}

function start() {
  unlockAudio();
  world = createWorld({ seed: Math.floor(Math.random() * 2 ** 32) });
  renderer.reset();
  owed = 0;
  show('play');
}

function showResult() {
  const r = world.result;
  $('#outcome').textContent = r.outcome === 'escaped' ? T.escaped : T.caught;
  $('#result').dataset.outcome = r.outcome;
  $('#stats').replaceChildren(...[
    [T.survived, T.sec(Math.floor(r.survived))],
    [T.rank, T.rankOf(r.rank, r.runners)],
    [T.fouls, r.fouls],
    [T.unseenFouls, r.unseenFouls],
    [T.penalties, r.penalties],
  ].map(([k, v]) => {
    const row = document.createElement('div');
    const [dt, dd] = [document.createElement('dt'), document.createElement('dd')];
    dt.textContent = k;
    dd.textContent = v;
    row.append(dt, dd);
    return row;
  }));
  show('result');
}

$('#start').onclick = start;
$('#again').onclick = async () => { await requestAdBreak(); start(); };
$('#home').onclick = $('#quit').onclick = () => show('title');
$('#resume').onclick = () => show('play');
$('#pauseBtn').onclick = () => show('pause');
addEventListener('keydown', (e) => {
  if (e.code !== 'Escape' && e.code !== 'KeyP') return;
  if (state === 'play') show('pause');
  else if (state === 'pause') show('play');
});
addEventListener('blur', () => { if (state === 'play') show('pause'); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') show('pause'); });

const cast = $('#cast');
for (const id of ['dogu', 'pyoko', 'tanukeru', 'hariki', 'puko', 'kuroe', 'hoo']) {
  const cv = sprite(id, id === 'hoo' ? 'normal' : 'foul');
  cast.append(cv);
}

let overFor = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (state === 'play') {
    owed += dt;
    while (owed >= STEP) {
      owed -= STEP;
      step(world, input.read());
      renderer.react(world);
    }
    overFor = world.phase === 'over' ? overFor + dt : 0;
    if (overFor > 1.1) showResult();
  }
  renderer.render(world, state === 'play' ? dt : 0, state !== 'title');
  requestAnimationFrame(frame);
}
show('title');
requestAnimationFrame(frame);

// 動作確認用（?debug のときだけ）
if (new URLSearchParams(location.search).has('debug')) window.__rough = { sprite, get world() { return world; }, getPlayer };
