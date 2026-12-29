// 広告の差し込み口はこの関数だけ。広告SDKは組み込んでいない（ラウンドの合間に呼ばれる）。
export async function requestAdBreak() {}

// ゲームを終わる。アプリ（exe）ではウィンドウが閉じて終了する。
// ブラウザでは断られることがあり、そのときは何も起きない（エラーにもならない）ので、呼ぶ側で終了画面を出しておく
export function quitApp() {
  window.close();
}
