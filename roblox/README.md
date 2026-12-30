# ROUGH Tag（Roblox 版）

段階1「土台」。校庭1つで、90秒のラウンドが回り続ける。進み具合・未検証事項・質問は [REPORT.md](REPORT.md)。

## 遊ぶ（Roblox Studio）

`RoughTag.rbxlx` を Studio で開き、再生（F5）する。自分で作るときは、[Rojo](https://rojo.space) を入れて次を実行する。

```
cd roblox
mkdir -p build
rojo build -o build/RoughTag.rbxlx   # place ファイルを作る
rojo serve                           # または、開いている Studio へ変更を流し込む
```

複数人の動きは、Studio の「テスト」にあるローカルサーバー（2人以上）で確かめられる。

| 操作 | PC | タッチ | コントローラー |
|---|---|---|---|
| 移動・カメラ・ジャンプ | Roblox の標準 | 同じ | 同じ |
| 走る（押し続ける） | Shift | 「走る」ボタン | L2／LT |

## 中身

- `src/shared/` 試合の進行（`Match`）、AI（`Brain`）、ホー先生（`Owl`）、校庭の配置（`Stage`）、数値（`Config`）。Roblox の機能を使わないので、Studio の外でも試験できる
- `src/server/` 校庭と体を組み立て、`Match` を進める。捕獲・時間・視界はすべてここで決まる
- `src/client/` 「走る」の入力と表示だけ

体の移動だけは Roblox の標準どおり本人の端末が計算し、サーバーが速さと範囲を確かめて、おかしければ戻す（REPORT.md の R1）。

## 試験

道具の版は `rokit.toml` にある。

```
lune run tests/run      # 試合・AI・視界・校庭の配置
rojo build -o build/RoughTag.rbxlx && lune run tests/smoke   # サーバーと端末のスクリプトを代用品の上で動かす
selene src && stylua --check src tests
```
