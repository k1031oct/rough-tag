// 元のゲームの効果音とBGM（../src/view/audio.js と music.js）を、そのまま音のファイルに書き出す。
//   node tools/render-sounds.mjs <出力先>    playwright（Chromium）と ffmpeg を使う
// できた4本を Roblox にアップロードし、番号を src/shared/View/SoundFiles.luau に書くと、元と同じ音で鳴る。
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, '../../src');
const out = path.resolve(process.argv[2] ?? path.join(here, '../sounds'));
const table = path.join(here, '../src/shared/View/SoundFiles.luau');
const load = (from) => createRequire(from)('playwright');
let playwright;
try { playwright = load(import.meta.url); } catch { playwright = load(execFileSync('npm', ['root', '-g']).toString().trim() + '/'); }

const browser = await playwright.chromium.launch();
const page = await browser.newPage();
await page.route('http://game/**', (route) => {
  const name = new URL(route.request().url()).pathname;
  if (name === '/') return route.fulfill({ contentType: 'text/html', body: '' });
  return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(src, name)) });
});
await page.goto('http://game/');
const made = await page.evaluate(async () => {
  const RATE = 44100;
  const GAIN = 3; // ファイルが小さすぎないように、全部を同じだけ大きくしておく（鳴らすときに戻す）
  // 本物の音の部品を使い、時刻だけこちらで進める
  const wrap = (off) => {
    const amp = off.createGain();
    amp.gain.value = GAIN;
    amp.connect(off.destination);
    return { currentTime: 0, state: 'running', destination: amp, createOscillator: () => off.createOscillator(), createGain: () => off.createGain() };
  };
  const pack = (buffer, from, to) => {
    const data = buffer.getChannelData(0).subarray(Math.round(from * RATE), Math.round(to * RATE));
    let peak = 0;
    const pcm = new Int16Array(data.length);
    data.forEach((v, i) => { peak = Math.max(peak, Math.abs(v)); pcm[i] = Math.max(-1, Math.min(1, v)) * 32767; });
    const bytes = new Uint8Array(pcm.buffer);
    let str = '';
    for (let i = 0; i < bytes.length; i += 0x8000) str += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { pcm: btoa(str), peak, sec: to - from };
  };
  const files = {};

  const LONG = 80;
  const off = new OfflineAudioContext(1, RATE * LONG, RATE);
  const ctx = wrap(off);
  window.AudioContext = function () { return ctx; };
  window.setInterval = () => 0;
  const { SFX, unlockAudio } = await import('/view/audio.js');
  const { save } = await import('/view/save.js');
  save.volume = 3;
  unlockAudio();
  const spans = {};
  for (const [name, play] of Object.entries(SFX)) {
    let end = 0;
    const make = ctx.createOscillator;
    ctx.createOscillator = () => {
      const o = make();
      const stop = o.stop.bind(o);
      o.stop = (t) => { end = Math.max(end, t); stop(t); };
      return o;
    };
    play(true);
    ctx.createOscillator = make;
    spans[name] = [ctx.currentTime, end + 0.02];
    ctx.currentTime = end + 0.15;
  }
  files.sfx = pack(await off.startRendering(), 0, ctx.currentTime);

  const { SONGS, arrange, createPlayer } = await import('/view/music.js');
  for (const [name, song] of Object.entries(SONGS)) {
    const { steps, step } = arrange(song);
    const long = steps * step;
    const deck = new OfflineAudioContext(1, Math.ceil(RATE * (long * 2 + 1)), RATE);
    const time = wrap(deck);
    const player = createPlayer(time);
    for (; time.currentTime < long * 2 + 0.5; time.currentTime += 0.1) player.update(name, 1);
    // 2周目を切り出す。前の周の余韻が頭に入るので、つなぎ目が分からない
    files[name] = pack(await deck.startRendering(), 0.05 + long, 0.05 + long * 2);
  }
  return { files, spans, GAIN };
});
await browser.close();

fs.mkdirSync(out, { recursive: true });
for (const [name, f] of Object.entries(made.files)) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', '44100', '-ac', '1', '-i', 'pipe:0', '-c:a', 'libvorbis', '-q:a', '5', path.join(out, `${name}.ogg`)], { input: Buffer.from(f.pcm, 'base64') });
  console.log(name, `${f.sec.toFixed(1)}秒`, `最大 ${f.peak.toFixed(2)}`, `${Math.round(fs.statSync(path.join(out, `${name}.ogg`)).size / 1024)}KB`);
}
const rows = Object.entries(made.spans).map(([k, [a, b]]) => `\t\t${k} = { ${a.toFixed(3)}, ${b.toFixed(3)} },`).join('\n');
const now = fs.readFileSync(table, 'utf8');
fs.writeFileSync(table, now.replace(/\tGAIN = [\s\S]*$/, `\tGAIN = ${made.GAIN},\n\tSPRITE = {\n${rows}\n\t} :: { [string]: { number } },\n}\n`));
