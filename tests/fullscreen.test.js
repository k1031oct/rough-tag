// 全画面の切り替え（Fullscreen API）
import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { canFullscreen, isFullscreen, isFullscreenKey, toggleFullscreen } from '../src/view/platform.js';

const withDocument = (doc, run) => {
  const old = globalThis.document;
  globalThis.document = doc;
  try {
    return run();
  } finally {
    globalThis.document = old;
  }
};

test('全画面：押すたびに、ページ全体の全画面と解除が入れ替わる', () => {
  const root = { requestFullscreen() { doc.fullscreenElement = root; return Promise.resolve(); } };
  const doc = { fullscreenEnabled: true, fullscreenElement: null, documentElement: root, exitFullscreen() { doc.fullscreenElement = null; return Promise.resolve(); } };
  withDocument(doc, () => {
    for (const on of [true, false, true]) {
      toggleFullscreen();
      assert.equal(isFullscreen(), on);
    }
  });
});

test('全画面：使えない・禁止・断られた・例外のどれでも、エラーにならない', async () => {
  const stray = [];
  const note = (e) => stray.push(e);
  process.on('unhandledRejection', note);
  const no = () => assert.fail('禁止されているのに呼んだ');
  for (const [able, doc] of [
    [false, { documentElement: {} }], // API がない（iPhone など）
    [false, { fullscreenEnabled: false, documentElement: { requestFullscreen: no } }], // 埋め込み枠で禁止
    [true, { fullscreenEnabled: true, documentElement: { requestFullscreen: () => Promise.reject(new TypeError('denied')) } }],
    [true, { fullscreenEnabled: true, documentElement: { requestFullscreen() { throw new Error('denied'); } } }],
    [true, { fullscreenEnabled: true, documentElement: { requestFullscreen() {} } }], // 約束を返さない古い実装
  ]) {
    withDocument(doc, () => {
      assert.equal(canFullscreen(), able);
      assert.doesNotThrow(toggleFullscreen);
      assert.equal(isFullscreen(), false);
    });
  }
  await new Promise((r) => setTimeout(r, 20));
  process.off('unhandledRejection', note);
  assert.deepEqual(stray, []);
});

test('全画面：キーは F11 と Alt+Enter だけで、ふつうの Enter やほかの組み合わせには反応しない', () => {
  const on = (code, mods = {}) => isFullscreenKey({ code, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods });
  assert.ok(on('F11') && on('Enter', { altKey: true }) && on('NumpadEnter', { altKey: true }));
  for (const [code, mods] of [['Enter'], ['Space', { altKey: true }], ['F11', { altKey: true }], ['F11', { ctrlKey: true }], ['F11', { shiftKey: true }], ['Enter', { altKey: true, ctrlKey: true }], ['Enter', { altKey: true, metaKey: true }]]) {
    assert.equal(on(code, mods), false, `${code} ${JSON.stringify(mods)}`);
  }
});

test('全画面：ボタンはせっていにあり、日英の文言がそろっている', async () => {
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  const settings = html.split('<section id="settings"')[1].split('</section>')[0];
  assert.match(settings, /<button id="full" class="pick" data-t="fullscreen" aria-pressed="false">/);
  assert.match(settings, /<kbd>F11<\/kbd> \/ <kbd>Alt<\/kbd>\+<kbd>Enter<\/kbd>/);
  const old = globalThis.location;
  try {
    for (const lang of ['ja', 'en']) {
      globalThis.location = { search: `?lang=${lang}` };
      const { T } = await import(`../src/view/strings.js?full-${lang}`);
      assert.ok(T.screen && T.fullscreen, lang);
    }
  } finally {
    globalThis.location = old;
  }
});
