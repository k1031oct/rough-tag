// 広告の差し込み口はこの関数だけ。広告SDKは組み込んでいない（ラウンドの合間に呼ばれる）。
export async function requestAdBreak() {}

// ゲームを終わる。アプリ（exe）は終了の窓口 window.roughQuit() を用意しているので、あればそれだけを呼ぶ。
// なければウィンドウを閉じてみる。ブラウザに断られても何も起きない（エラーにもならない）ので、
// 閉じる前に stay（終了画面を出す）を呼んでおく。窓口が失敗したときも、こちらに回る
export function quitApp(stay = () => {}) {
  const close = () => { stay(); window.close(); };
  if (typeof window.roughQuit !== 'function') { close(); return; }
  try {
    Promise.resolve(window.roughQuit()).catch(close);
  } catch {
    close();
  }
}

// 全画面（ブラウザ標準の Fullscreen API）。使えない環境や、断られたときは何も起きない（エラーにもならない）
export const canFullscreen = () => Boolean(document.fullscreenEnabled && document.documentElement.requestFullscreen);
export const isFullscreen = () => Boolean(document.fullscreenElement);
export function toggleFullscreen() {
  if (!canFullscreen()) return;
  try {
    const done = isFullscreen() ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    done?.catch?.(() => {});
  } catch { /* 今の大きさのまま続ける */ }
}
// F11 か Alt+Enter（ほかの修飾キーが付いた物は、ブラウザや OS に任せる）
export const isFullscreenKey = (e) => !e.ctrlKey && !e.metaKey && !e.shiftKey
  && (e.altKey ? e.code === 'Enter' || e.code === 'NumpadEnter' : e.code === 'F11');
