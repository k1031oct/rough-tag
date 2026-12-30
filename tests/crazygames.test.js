// CrazyGames 版：中身は体験版と同じで、独自の全画面だけを外す。SDK・広告・外部への通信は入れない。ほかの2つの版には影響しない
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bundle, page } from '../tools/build.mjs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const load = async (entry, options) => import(`data:text/javascript,${encodeURIComponent(`${await bundle(entry, { format: 'esm', ...options })}\n// ${Math.random()}`)}`);

test('CrazyGames 版：全画面は、ブラウザが対応していても使えない扱いになる', async () => {
  const site = await load('src/view/platform.crazygames.js', { crazygames: true });
  const normal = await load('src/view/platform.js');
  assert.deepEqual(Object.keys(site).sort(), Object.keys(normal).sort(), '差し替えられるよう、名前をそろえる');
  const had = globalThis.document;
  let asked = 0;
  const root = { requestFullscreen() { asked++; } };
  globalThis.document = { fullscreenEnabled: true, fullscreenElement: null, documentElement: root };
  try {
    assert.equal(normal.canFullscreen(), true);
    assert.equal(site.canFullscreen(), false);
    site.toggleFullscreen();
    assert.equal(asked, 0);
    normal.toggleFullscreen();
    assert.equal(asked, 1);
  } finally { globalThis.document = had; }
});

test('CrazyGames 版：制限は体験版と同じ', async () => {
  const [site, demo] = await Promise.all([{ crazygames: true }, { trial: true }].map((o) => bundle('src/logic/match.js', o)));
  assert.equal(site, demo);
  const html = await page({ crazygames: true });
  assert.ok(html.includes('体験版') && html.includes('Full version'));
});

test('CrazyGames 版：全画面の処理とボタンを含まず、SDK・外部ファイル・絶対パスもない', async () => {
  const [site, demo] = await Promise.all([page({ crazygames: true }), page({ trial: true })]);
  assert.ok(demo.includes('requestFullscreen'));
  assert.ok(!site.includes('requestFullscreen') && !site.includes('exitFullscreen'));
  const rule = read('../src/crazygames.css').trim();
  assert.ok(site.includes(rule) && !demo.includes(rule));
  assert.ok(!/crazygames\.com|CrazyGames\.SDK/.test(site));
  assert.ok(!/<(script|link|img|iframe)\b[^>]*\b(src|href)=["'](?!data:)/.test(site));
});

test('CrazyGames 版：dist は今のソースから作った物で、公式の上限（最初の読み込み 50MB。モバイルのトップ掲載は 20MB）に収まる', async () => {
  const dist = read('../dist/crazygames/index.html');
  assert.ok(dist === await page({ crazygames: true }), 'npm run build:crazygames をやり直す');
  assert.ok(Buffer.byteLength(dist) < 20e6);
});
