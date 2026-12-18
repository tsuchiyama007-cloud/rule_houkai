# ルール崩壊！

**ゲームが勝手にルールを変えてくる。** 予測不能型・理不尽攻略バカゲー（スマホ縦画面）。

- Expo（React Native）SDK 58 ＋ TypeScript。描画は `@shopify/react-native-skia`
- 出力：**ブラウザ（PWA）／Android（APK・AAB）／iPhone（シミュレーター用・署名済み IPA）**
- ビルドは GitHub Actions だけで行う（EAS などの有料サービスは使わない）
- 仕様：[`docs/GAME_SPEC.md`](docs/GAME_SPEC.md)・[`docs/MASTER_PROMPT.md`](docs/MASTER_PROMPT.md)、仕様との違い：[`SPEC_NOTES.md`](SPEC_NOTES.md)

## 進み具合

| Phase | 内容 | 状態 |
|---|---|---|
| 1 | 基本ゲーム（移動・攻撃・敵・障害物・HP・スコア・タイマー・ゴール・ゲームオーバー・リトライ） | **完了** |
| 2 | ルール変更（RuleManager・抽選・10 種類・予告・継続時間・組み合わせ） | **完了** |
| 3 | 行動反応（BehaviorMonitor）・敵大量発生・難易度補正・特殊能力 4 種 | **完了** |
| 4 | ルール図鑑・実績 13 種・キャラクター 4 種・スキン 3 種・保存データ版 2 | **完了** |
| 5 | デイリーチャレンジ・端末内ランキング・リプレイ記録・オンラインランキング（Cloudflare。設置は `server/README.md`） | **完了**（サーバーの設置待ち） |
| 6 | 公開準備：効果音・BGM・振動・設定・遊び方・エラー時の復帰・難易度検証・ストア素材（実機テスト・申請は `docs/RELEASE_CHECKLIST.md`。広告は将来） | **一部完了** |

## 遊び方

- 画面のどこでも左右にドラッグ → 自機が動く
- 右下の「攻撃」→ 名刺を投げる（押しっぱなしで連射）
- 120 秒進んでゴールに着けばクリア。HP（♥3）が 0 でゲームオーバー
- パソコン：←→ 移動／Space 攻撃／Esc 一時停止（マウスのドラッグでも移動）
- 15 秒を過ぎると、予告（約 2 秒）のあとでルールが変わる。時間が進むほど、ルールが重なる
- 同じ攻め方を続けると、ゲームに見抜かれて対抗ルールが出る（1 プレイ最大 3 回）
- ホーム画面で特殊能力を 1 つ選ぶ（左下のボタンで 1 回使える。パソコンは Shift）
- デイリーチャレンジ：毎日（日本時間 0 時）全員同じステージ。特殊能力も日替わりで固定
- 出会ったルールと組み合わせはルール図鑑へ。実績を取るとキャラクター・スキンが増える（見た目だけ）

### ルールを 1 つずつ試す（試験モード・ブラウザのみ）

URL の最後に `?test=ルールID` を付けると、そのルールが 3 秒後から出ます（記録は保存しません）。
例：`http://localhost:8081/?test=gravity`、`?test=mirror,floor`、`?test=all`（10 種類を順番に）

| ID | ルール | ID | ルール |
|---|---|---|---|
| `mirror` | 左右反転 | `giant` | 敵巨大化 |
| `turbo` | 超高速 | `clone` | 分身モード |
| `gravity` | 重力反転 | `floor` | 床消失 |
| `traitor` | 敵味方逆転 | `goalEscape` | ゴール逃亡 |
| `noAttack` | 攻撃禁止 | `rotate` | 画面回転 |
| `swarm` | 敵大量発生（行動反応専用） | | |

## はじめての準備（Windows）

1. [Node.js](https://nodejs.org/) の LTS 版（22 以上）と [Git](https://git-scm.com/) を入れる
2. このフォルダでコマンドプロンプト（または PowerShell）を開き、

```bash
npm install          # 必要な部品を入れる（数分かかります）
npm run web          # ブラウザで起動 → 表示された http://localhost:8081 を開く
```

スマホで試すときは、スマホに「Expo Go」アプリを入れて `npm start` の QR コードを読み取ります。
（Expo Go の版が SDK 58 に対応していない場合は、下の Android ビルドの APK を使ってください）

## コマンド

| コマンド | 内容 |
|---|---|
| `npm run web` | ブラウザで開発用に起動 |
| `npm start` | スマホ（Expo Go）用に起動 |
| `npm run typecheck` | 型チェック |
| `npm test` | 自動テスト（Jest） |
| `npm run build:pwa` | PWA を `dist/` に書き出す |

## GitHub での公開・ビルド

### 最初に 1 回だけ

1. GitHub で新しいリポジトリ（例：`rule-houkai`）を作り、このフォルダを push する
   ```bash
   git remote add origin https://github.com/<ユーザー名>/rule-houkai.git
   git push -u origin main
   ```
2. リポジトリの **Settings → Pages → Source** を「**GitHub Actions**」にする

### ブラウザ版（PWA）

`main` に push すると自動で「型チェック → テスト → ビルド → 公開」されます（`.github/workflows/deploy-pwa.yml`）。
公開先：`https://<ユーザー名>.github.io/rule-houkai/`
スマホのブラウザで開き「ホーム画面に追加」すると、アプリのように全画面で遊べます。2 回目からはオフラインでも動きます。

> ブラウザ版は描画エンジン（canvaskit.wasm・約 8MB）を最初に読み込むため、初回の起動に少し時間がかかります。

### Android 版

Actions タブ →「**Build Android**」→「Run workflow」（`v1.0.0` などのタグを push しても実行）。
終わったら実行結果の下の **Artifacts** から取り出します。

- `rule-houkai-apk`：スマホに直接入れて試せる APK
- `rule-houkai-aab`：Google Play に提出する AAB

#### Android の署名鍵（Google Play に出すとき）

鍵がなくてもビルドはできます（デバッグ鍵で署名。試すことはできるが、ストアには出せない）。
ストアに出すときは、一度だけ鍵を作り、**絶対に無くさない場所**に保管してください（無くすとアプリを更新できなくなります）。

```bash
keytool -genkeypair -v -keystore release.jks -alias rulehoukai -keyalg RSA -keysize 2048 -validity 10000
# Windows（PowerShell）で Base64 にする
[Convert]::ToBase64String([IO.File]::ReadAllBytes("release.jks")) | Set-Clipboard
```

リポジトリの **Settings → Secrets and variables → Actions → New repository secret** に登録：

| 名前 | 中身 |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | 上でコピーした文字列 |
| `ANDROID_KEYSTORE_PASSWORD` | 鍵ファイルのパスワード |
| `ANDROID_KEY_ALIAS` | `rulehoukai` |
| `ANDROID_KEY_PASSWORD` | 鍵のパスワード |

### iPhone 版

Actions タブ →「**Build iOS**」→「Run workflow」。

- `rule-houkai-ios-simulator`：Mac の Xcode シミュレーター用（署名不要。誰でも作れる）
- `rule-houkai-ipa`：実機・TestFlight 用（下の署名情報を登録したときだけ作られる）

#### iPhone 版の署名（実機・TestFlight に出すとき）

Apple Developer Program（有料・年額）への登録が必要です。
Apple Developer サイトで「Apple Distribution 証明書」と、アプリ ID `com.rulehoukai.app` の「プロビジョニングプロファイル（App Store）」を作り、Secrets に登録します。

| 名前 | 中身 |
|---|---|
| `IOS_CERTIFICATE_P12_BASE64` | 証明書（.p12）を Base64 にしたもの |
| `IOS_CERTIFICATE_PASSWORD` | .p12 のパスワード |
| `IOS_PROVISIONING_PROFILE_BASE64` | プロファイル（.mobileprovision）を Base64 にしたもの |
| `IOS_TEAM_ID` | チーム ID（10 文字） |
| `APPSTORE_API_KEY_ID`（任意） | App Store Connect API キーの ID（TestFlight 自動アップロード用） |
| `APPSTORE_API_ISSUER_ID`（任意） | 同 Issuer ID |
| `APPSTORE_API_KEY_P8_BASE64`（任意） | 同 .p8 を Base64 にしたもの |

## フォルダ構成

```
App.tsx                 画面の切り替え（ホーム／ゲーム／リザルト）
index.ts                起動（ブラウザでは描画エンジンを読み込んでから起動）
src/game/               ゲームのロジック（画面に依存しない。テスト対象）
  config.ts             数値の設定（速度・HP・点数など）
  engine.ts             1 ステップの処理（移動・攻撃・当たり判定・HP・ゴール）
  spawner.ts            敵・障害物の出現（回避不能な配置を作らない）
  score.ts              スコア計算（§14）
  rng.ts                シード付き乱数（§12）
  rules/manager.ts       ルールの開始・終了・予告・上限（RuleManager）
  rules/randomizer.ts    ルールの抽選（RuleRandomizer）
  rules/compatibility.ts 同時発動できない組み合わせ（RuleCompatibility）
  rules/effects.ts       10 種類＋敵大量発生のルールの効果
  behavior/monitor.ts    行動の監視（BehaviorMonitor）
  difficulty.ts          難易度の補正（DifficultyManager）
  abilities.ts           特殊能力（PlayerAbility）
src/data/entities.ts    敵・障害物・キャラクターの定義
src/data/rules.ts       ルールの定義（名前・説明・★・継続時間・ウェイトなど。RuleData）
src/data/behaviors.ts   行動反応の条件と制限（§7）
src/data/abilities.ts   特殊能力の定義（§3-3）
src/data/achievements.ts 実績の定義（§11-3）
src/data/combos.ts      名前付きの組み合わせ（図鑑）
src/data/skins.ts       スキンの定義
src/game/progress.ts    1 プレイの結果を保存データへ反映（図鑑・合計・実績・解放・ランキング・デイリー）
src/game/daily.ts       デイリーチャレンジのシード（日本時間の日付から）
src/game/replay.ts      入力の記録と再生（リプレイ・スコアの確認）
src/game/bot.ts         難易度検証用のボット（テスト専用）
src/systems/sound.ts    効果音・BGM・振動
assets/sounds/          効果音・BGM（scripts/synth_sounds.py で合成した自作）
docs/STORE_LISTING.md   ストアに載せる文言
docs/RELEASE_CHECKLIST.md 実機テストと申請の手順
docs/store/             ストア用の画面写真・フィーチャーグラフィック
src/render/drawCharacter.ts キャラクターの描画
src/input/controller.ts タッチ（複数指）・マウス・キーの入力
src/render/             Skia での描画
src/screens/            ホーム・ゲーム・リザルト画面
src/systems/save.ts     保存（ハイスコア・クリア回数など）
src/ui/                 ボタン・色・ルールの予告表示（RuleBanner＝WarningController の表示）
__tests__/              自動テスト
public/                 PWA 用（manifest・Service Worker・アイコン）
plugins/                Android のリリース署名設定
scripts/                PWA ビルド・canvaskit.wasm のコピー
docs/                   仕様書（GAME_SPEC.md・MASTER_PROMPT.md）
server/                 オンラインランキングのサーバー（Cloudflare Workers + D1。設置手順は server/README.md）
src/systems/online.ts   オンラインランキングとの通信
src/data/nickname.ts    自動ニックネーム
.github/workflows/      CI・PWA 公開・Android・iOS のビルド
```

`android/` と `ios/` は `app.json` から自動生成されるため、リポジトリには入れていません。
