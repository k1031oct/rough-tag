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
