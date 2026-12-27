# rough 鬼ごっこ / ROUGH Tag

鬼ごっこ、ただし殴れる。 / Tag, but you can punch.

`dist/index.html` をブラウザで開くと遊べます（サーバー不要、通信なし）。
言語はブラウザの設定に従います。`?lang=en` / `?lang=ja` で切り替えられます。
WebGL 2 が必要です。画質は端末の速度に合わせて自動で下がります。`?quality=0`（高）〜`?quality=2`（低）で固定できます。

| 操作 | PC | タッチ |
|---|---|---|
| 移動 | WASD／矢印 | 左側の仮想スティック |
| ダッシュ | Shift | Dash |
| スライディング | Space | Slide |
| パンチ | E／J | Punch |
| 一時停止 | Esc／P | II |

## 開発

```
npm install     # three（描画）と esbuild（ビルド）
npm run build   # dist/index.html を作る
npm test        # ロジックと、視界の表示がロジックと一致するかのテスト
npm run sim     # 犯則の方針ごとの成績を計測
```

- `src/logic/` ゲームロジック。DOM・描画・音に依存しない。数値は `config.js` に集約
- `src/view/` 表現層（Three.js による3D描画、HUD、入力、音、文言、広告の差し込み口 `platform.js`）
- `docs/` 設計書と実装指示書、`REPORT.md` 進捗・未検証事項・質問
