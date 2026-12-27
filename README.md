# rough 鬼ごっこ / ROUGH Tag

鬼ごっこ、ただし殴れる。 / Tag, but you can punch.

`dist/index.html` をブラウザで開くと遊べます（サーバー不要、通信なし）。
言語はブラウザの設定に従います。`?lang=en` / `?lang=ja` で切り替えられます。
WebGL 2 が必要です。画質は端末の速度に合わせて自動で下がります。`?quality=0`（高）〜`?quality=2`（低）で固定できます。

| 操作 | PC | タッチ |
|---|---|---|
| 移動 | WASD／矢印 | 左側の仮想スティック |
| ダッシュ | Shift | ダッシュ |
| 固有犯則（キャラごと） | Space | 犯則名のボタン（青） |
| 共通犯則（ラウンド前に1つ選ぶ） | E／J | 犯則名のボタン（赤） |
| 一時停止 | Esc／P | II |

にげろ（逃げる側）とおに（鬼）の2モード。3ラウンドで1プレイです。記録は端末内に保存されます。

## 開発

```
npm install     # three（描画）と esbuild（ビルド）
npm run build   # dist/index.html を作る
npm test        # ロジックと、視界の表示がロジックと一致するかのテスト
npm run sim     # 方針・キャラ・犯則ごとの成績を計測（npm run sim 60 run のように回数とモードを指定可）
```

- `src/logic/` ゲームロジック。DOM・描画・音に依存しない。数値は `config.js` に集約
- `src/view/` 表現層（Three.js による3D描画、HUD、入力、音、文言、端末内への保存、広告の差し込み口 `platform.js`）
- `docs/` 設計書と実装指示書、`REPORT.md` 進捗・未検証事項・質問
