# ROUGH Tag（Roblox 版）

ブラウザ版（この上の階層）を Roblox に移植したもの。ルール・数値・キャラ・5ステージ・画面は元に合わせ、進行だけを「止まらずに回り続けるサーバー」に変えてある。
元との違い・未検証事項・質問は [REPORT.md](REPORT.md)。

## 遊ぶ（Roblox Studio）

`RoughTag.rbxlx` を Studio で開き、再生（F5）する。自分で作るときは、[Rojo](https://rojo.space) を入れて次を実行する。

```
cd roblox
mkdir -p build
rojo build -o build/RoughTag.rbxlx   # place ファイルを作る
rojo serve                           # または、開いている Studio へ変更を流し込む
```

複数人の動きは、Studio の「テスト」にあるローカルサーバー（2人以上）で確かめられる。

| 操作 | マウスとキーボード | キーボードだけ | コントローラー | タッチ |
|---|---|---|---|---|
| 移動 / カメラ | WASD / マウス | 矢印 / C・V | 左 / 右スティック | 左をなぞる / 右をなぞる |
| ダッシュ / ジャンプ | Shift / Space | 同じ | LT / A | ボタン / そのボタンをちょん押し |
| 犯則 | 左・右クリック、Q | Z・X・Q | X・B・Y | ボタン |
| 固有犯則 / あおり / 掴む | E / F / G | 同じ | RB / LB / RT | ボタン |
| エモート / 一時停止 | R / P | 同じ | View / Roblox のメニュー | ボタン |

Esc は Roblox のメニューなので、一時停止は P、メニューで戻るのは BackSpace にした。

## 中身

- `src/shared/Logic/` 試合のルール、犯則、AI、ホー先生、ステージ（元の `src/logic`）。同じ種と入力なら元と同じ結果になる
- `src/shared/Meta/` ショップ、シーズン、ポイント、文言（元の `src/meta` と `strings.js`）
- `src/shared/Game/Session.luau` サーバーの進行。席、入退室、ラウンドの循環、成績、買い物の確認
- `src/shared/Net/` 送る形（`Codec`）と、端末側の先読み・補間（`Mirror`）
- `src/shared/View/` 見た目、カメラ、HUD、メニュー、音（元の `src/view`）
- `src/server/Main.server.luau`、`src/client/` それぞれの入口と、端末の操作
- `src/player/` Roblox の標準の操作とカメラを止める、空のモジュール

端末がサーバーに送るのは、押している操作と、メニューでの頼みごとだけ。移動・捕獲・視界・悪名・ポイントはすべてサーバーが決める。

## 記録の保存

DataStore の `rough-tag` に、1人1件（`u` と UserId の名前）で保存する。Studio で試すときは `rough-tag-studio` に分かれる。
Studio で保存を試すには、place を Roblox に公開（非公開のままでよい）し、「ゲーム設定 → セキュリティ」で「Studio の API サービスへのアクセス」を許可する。していないと、保存なしで動く。
本人から記録の削除を求められたときは、この1件を消す。

## 音

元のゲームは音をその場で合成していた。Roblox ではできないので、最初から入っている短い音の高さを変えて代わりに鳴らしている。
元と同じ音は `sounds/` の4本に書き出してある。Roblox にアップロードし、番号を `src/shared/View/SoundFiles.luau` に書くと、そちらが鳴る。
作り直すときは `node tools/render-sounds.mjs`（playwright と ffmpeg を使う）。

## 試験

道具の版は `rokit.toml` にある。`stylua` を自分でビルドするときは `--features luau` を付ける。

```
sh tests/all.sh                      # サーバーの進行、通信、メニュー、入口どうしの接続（約20秒）
mkdir -p build                       # 元のゲームと1歩ずつ比べる
node tests/parity/trace.mjs 1 40 > build/trace.txt && lune run tests/parity/compare build/trace.txt
selene src && stylua --check src tests
```

`tests/preview/` は、3Dの場面と画面の部品を Studio の外へ書き出す道具（見た目の確認用）。
