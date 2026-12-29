// 広告の差し込み口はこの関数だけ。広告SDKは組み込んでいない（ラウンドの合間に呼ばれる）。
export async function requestAdBreak() {}

// ゲームを終わる。アプリ（exe）ではウィンドウが閉じて終了する。
// ブラウザでは断られることがあり、そのときは何も起きない（エラーにもならない）ので、呼ぶ側で終了画面を出しておく
export function quitApp() {
  window.close();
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
