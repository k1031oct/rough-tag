# rough 鬼ごっこ / ROUGH Tag

鬼ごっこ、ただし殴れる。 / Tag, but you can punch.

`dist/index.html` をブラウザで開くと遊べます（サーバー不要、通信なし）。
言語はブラウザの設定に従います。`?lang=en` / `?lang=ja` で切り替えられます。

| 操作 | PC | タッチ |
|---|---|---|
| 移動 | WASD／矢印 | 左側の仮想スティック |
| ダッシュ | Shift | Dash |
| スライディング | Space | Slide |
| パンチ | E／J | Punch |
| 一時停止 | Esc／P | II |

## 開発

```
npm install     # ビルド用の esbuild のみ
npm run build   # dist/index.html を作る
npm test        # ロジックのテスト
npm run sim     # 犯則の方針ごとの成績を計測
```

- `src/logic/` ゲームロジック。DOM・描画・音に依存しない。数値は `config.js` に集約
- `src/view/` 表現層（描画、入力、音、文言、広告の差し込み口 `platform.js`）
- `docs/` 設計書と実装指示書、`REPORT.md` 進捗・未検証事項・質問
