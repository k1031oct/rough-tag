// CrazyGames へ出す版だけの platform.js（tools/build.mjs --crazygames で差し替わる）。
// 全画面はサイト側が用意し、ゲーム独自の全画面は禁止されているので、ボタンもキー（F11・Alt+Enter）も働かせない（Q68）。
// SDK は入れていない（Basic Launch では任意。Full Launch で入れるときは、ここに足す）
export * from './platform.js';
export const canFullscreen = () => false;
export const isFullscreen = () => false;
export function toggleFullscreen() {}
