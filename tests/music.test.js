// BGM：譜面の正しさ、画面と曲の対応、つなぎ・停止・再開の段取り。音の良し悪しはここでは確かめられない
import test from 'node:test';
import assert from 'node:assert/strict';
import { SONGS, arrange, createPlayer, readMelody, songFor } from '../src/view/music.js';

// 予約の内容だけを記録する、にせの AudioContext
function fakeContext(state = 'running') {
  const ctx = { currentTime: 0, state, started: [], gains: [], destination: {}, resume: async () => { ctx.state = 'running'; } };
  const param = () => {
    const calls = [];
    const log = (name) => (...a) => { calls.push([name, ...a]); };
    return { value: 1, calls, ...Object.fromEntries(['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues'].map((n) => [n, log(n)])) };
  };
  const node = (more) => ({ connect: (to) => to, disconnect() {}, ...more });
  ctx.createGain = () => { const g = node({ gain: param() }); ctx.gains.push(g); return g; };
  ctx.createOscillator = () => {
    const o = node({ frequency: param(), start: (t) => { ctx.started.push({ t, now: ctx.currentTime, hz: o.frequency.calls[0][1] }); }, stop() {} });
    return o;
  };
  return ctx;
}
const run = (ctx, player, name, seconds, level = 1) => {
  for (let i = 0; i < Math.round(seconds * 10); i++) {
    player.update(name, level);
    ctx.currentTime += 0.1;
  }
};

test('BGM：どの曲も、小節の長さとコードの数が譜面どおりで、音は鳴らせる高さ', () => {
  for (const [name, song] of Object.entries(SONGS)) {
    const bars = song.melody.flatMap(readMelody);
    bars.forEach((bar, i) => assert.equal(bar.reduce((sum, n) => sum + n.len, 0), 8, `${name} ${i + 1}小節目`));
    assert.equal(song.chords.split(' ').length, bars.length, name);
    for (const part of ['bass', 'comp', 'tick']) assert.equal(song[part].length, 8, `${name} ${part}`);
    const { notes, steps, step } = arrange(song);
    assert.ok(steps * step > 30, `${name} は短すぎる`);
    for (const n of notes) assert.ok(n.at >= 0 && n.at < steps && n.hz > 60 && n.hz < 2000, `${name} ${JSON.stringify(n)}`);
    // メロディは中音域に収まる
    for (const n of notes) if (n.part === 'lead') assert.ok(n.hz > 350 && n.hz < 1000, `${name} ${n.hz}`);
  }
  assert.throws(() => readMelody('h5'));
});

test('BGM：画面ごとに曲が決まり、プレイ中が一番速く、結果が一番ゆっくり', () => {
  for (const s of ['title', 'shop', 'season', 'custom', 'settings', 'mode', 'stage', 'char', 'ready']) assert.equal(songFor(s), 'menu', s);
  assert.equal(songFor('play'), 'play');
  assert.equal(songFor('final'), 'result');
  assert.equal(songFor('pause'), null);
  assert.equal(songFor('bye'), null);
  assert.ok(SONGS.play.bpm > SONGS.menu.bpm && SONGS.menu.bpm > SONGS.result.bpm);
});

test('BGM：最後まで行くと切れ目なく頭に戻り、音の抜けも重なりもない', () => {
  for (const name of Object.keys(SONGS)) {
    const { notes, steps, step } = arrange(SONGS[name]);
    const ctx = fakeContext();
    run(ctx, createPlayer(ctx), name, steps * step * 2 + 1);
    const [a, b] = [ctx.started.slice(0, notes.length), ctx.started.slice(notes.length, notes.length * 2)];
    assert.equal(b.length, notes.length);
    b.forEach((n, i) => {
      assert.equal(n.hz, a[i].hz);
      assert.ok(Math.abs(n.t - a[i].t - steps * step) < 1e-6, `${name} ${i}`);
    });
  }
});

test('BGM：曲が変わるときは、前の曲を下げてから次を始める', () => {
  const ctx = fakeContext();
  const player = createPlayer(ctx);
  run(ctx, player, 'menu', 3);
  const [, deck] = ctx.gains; // 0番は全体の音量、1番が最初の曲
  const at = ctx.currentTime;
  const before = ctx.started.length;
  player.update('play', 1);
  assert.equal(player.playing, 'play');
  const fade = deck.gain.calls.at(-1);
  assert.deepEqual(fade.slice(0, 3), ['setTargetAtTime', 0, at]);
  assert.ok(fade[3] > 0 && fade[3] < 0.3);
  assert.ok(ctx.started.length > before);
  for (const n of ctx.started.slice(before)) assert.ok(n.t >= at + 0.25);
});

test('BGM：止めて同じ曲に戻ると、止めた小節の頭から続く。別の曲をはさめば最初から', () => {
  const ctx = fakeContext();
  const player = createPlayer(ctx);
  const { notes, step } = arrange(SONGS.play);
  const from = (bar) => notes.filter((n) => n.at >= bar * 8).slice(0, 12).map((n) => n.hz);
  run(ctx, player, 'play', 8 * step * 2.5); // 3小節目の途中
  run(ctx, player, null, 2);
  let n = ctx.started.length;
  assert.equal(player.playing, null);
  run(ctx, player, null, 2);
  assert.equal(ctx.started.length, n, '止めている間は予約しない');
  run(ctx, player, 'play', 2);
  assert.deepEqual(ctx.started.slice(n, n + 12).map((o) => o.hz), from(2));
  run(ctx, player, 'menu', 1);
  n = ctx.started.length;
  run(ctx, player, 'play', 2);
  assert.deepEqual(ctx.started.slice(n, n + 12).map((o) => o.hz), from(0));
});

test('BGM：処理が長くつかえても、過去の時刻に予約せず、たまった音をまとめて鳴らさない', () => {
  const ctx = fakeContext();
  const player = createPlayer(ctx);
  run(ctx, player, 'play', 2);
  const n = ctx.started.length;
  ctx.currentTime += 5;
  run(ctx, player, 'play', 1);
  const late = ctx.started.slice(n);
  assert.ok(late.every((o) => o.t >= o.now));
  assert.ok(late.length < 40, `${late.length}`);
});

test('BGM：最初の操作までは音の準備もしない。音量「なし」と、隠れたページでは鳴らさない', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const made = [];
  globalThis.window = { AudioContext: function () { made.push(fakeContext('suspended')); return made[0]; } };
  globalThis.document = { hidden: false, addEventListener() {} };
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  const { save } = await import('../src/view/save.js');
  const { sceneSong, unlockAudio } = await import('../src/view/audio.js');
  const wait = (s) => { for (let i = 0; i < s * 10; i++) { made[0].currentTime += 0.1; t.mock.timers.tick(100); } };
  const count = () => made[0].started.length;
  sceneSong('title');
  assert.equal(made.length, 0);
  save.volume = 0;
  unlockAudio();
  await null;
  wait(2);
  assert.equal(count(), 0, 'なし');
  save.volume = 1;
  wait(1);
  assert.ok(count() > 0, '小');
  assert.equal(made[0].gains[0].gain.calls.at(-1)[1], 0.3);
  save.volume = 3;
  wait(1);
  assert.equal(made[0].gains[0].gain.calls.at(-1)[1], 1);
  document.hidden = true;
  wait(1);
  let n = count();
  wait(2);
  assert.equal(count(), n, '隠れている');
  document.hidden = false;
  sceneSong('play');
  wait(1);
  assert.ok(count() > n);
  sceneSong('pause');
  n = count();
  wait(2);
  assert.equal(count(), n, '一時停止');
  unlockAudio();
  assert.equal(made.length, 1);
});
