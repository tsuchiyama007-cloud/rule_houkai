# 公開までのチェックリスト（Phase 6）

上から順に進めます。☐ に ✓ を付けながら使ってください。

## 1. 実機テスト（Android）

1. GitHub の Actions →「Build Android」→「Run workflow」
2. 終わったら Artifacts の `rule-houkai-apk` をダウンロードし、スマホに入れる
   （「提供元不明のアプリ」の許可が必要。試し終わったら許可を戻す）

確認すること（MASTER_PROMPT §9・§10）：

- ☐ 起動する／縦画面に固定される／ノッチ・パンチホールで HUD が欠けない
- ☐ ドラッグで動く・攻撃できる・2 本指で「動きながら攻撃」できる
- ☐ 敵に当たると ♥ が減り、震える（設定で振動オフにすると震えない）
- ☐ 効果音・BGM が鳴る。マナーモードでは鳴らない。設定でオフにできる
- ☐ 15 秒ごろにルール予告 → 発動 → 時間で解除。複数のルールが重なる
- ☐ 同じ場所に居続けると「そこに居座るな！」が出る
- ☐ 一時停止・アプリを裏に回すと自動で一時停止・戻るボタンでホームへ
- ☐ ゴール／ゲームオーバー → リザルト → もう一回
- ☐ アプリを終了して起動し直しても、記録・図鑑・実績・選んだキャラクターが残る
- ☐ 2 分以上続けて遊んでも、カクつき・発熱・エラーがない（古めの機種でも）
- ☐ 画面の大きさが違う機種（小さいスマホ・大きいスマホ）で、ボタンが押しやすい

## 2. 実機テスト（iPhone）

- 誰でもできる：Actions →「Build iOS」の `rule-houkai-ios-simulator` を Mac の Xcode シミュレーターで動かす
- 実機で試すには Apple Developer Program（年 99 ドル）が必要。登録後、README の「iPhone 版の署名」の Secrets を入れると、`rule-houkai-ipa` ができ、TestFlight にも自動で上がる
- 確認することは Android と同じ（マナースイッチ・Dynamic Island・ホームバー付近のボタンも見る）

## 3. 難易度の調整

- 自動テスト `__tests__/balance.test.ts` で、腕前の違う 3 種類のボットに遊ばせて確認している
  - 詳しい結果：`BALANCE=1 npx jest __tests__/balance.test.ts`
- 2026-12-18 時点（300 プレイずつ）：初心者ボットのクリア率 約 26%・平均 98 秒生存、ふつう 約 48%、上級 約 54%。特定のルールだけで負けが集中していない
- 実際の人が遊んだ感想で、`src/game/config.ts`・`src/data/rules.ts`・`src/game/difficulty.ts` の数値を調整する

## 4. Google Play に出す

1. Play Console に登録（初回だけ 25 ドル。本人確認あり）
2. **個人アカウントの場合**：本番公開の前に「クローズドテスト」を 12 人以上・14 日間続けて行う決まりがある。テストに参加してくれる人を早めに集める
3. アプリを作成 → 「ストアの掲載情報」に `docs/STORE_LISTING.md` の文言と `docs/store/` の画像を入れる
4. 「データ セーフティ」「コンテンツのレーティング」「対象年齢」「広告」の質問に答える（答えの目安は STORE_LISTING.md）
5. 署名鍵を作って Secrets に登録（README「Android の署名鍵」）→ Build Android → `rule-houkai-aab` をアップロード
   - Play アプリ署名（Google が配布用の鍵を管理する仕組み）を使う。自分の鍵は「アップロード鍵」になる
6. 内部テスト → クローズドテスト → 本番 の順に進める

## 5. App Store に出す

1. Apple Developer Program に登録（年 99 ドル）
2. App Store Connect でアプリを作成（バンドル ID：`com.rulehoukai.app`）
3. 証明書・プロファイル・API キーを Secrets に登録（README「iPhone 版の署名」）→ Build iOS で TestFlight に上がる
4. スクリーンショット（`docs/store/ios-*.png`）・説明文・キーワード・プライバシーポリシー URL・年齢区分を入れて審査に出す

## 6. 公開のたびに

- `app.json` の `version`（例：1.0.0 → 1.0.1）を上げる。ビルド番号は Actions が自動で増やす
- 署名鍵（release.jks・.p12）は絶対に無くさない・コミットしない
