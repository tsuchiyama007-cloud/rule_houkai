# オンラインランキングのサーバー（Cloudflare Workers + D1）

アプリから送られたスコアを受け取り、ランキングを返す小さなサーバーです。**無料プランで動きます。**
（無料枠を超えても勝手に課金はされず、その日はエラーになるだけです。比較は `docs/ONLINE_RANKING.md`）

- 名前は端末ごとのランダムな ID から作る自動ニックネーム（「さすらいの社員 #1234」）。個人情報は扱いません
- 値の範囲チェック・連投制限（10 秒）・デイリーのシード確認で、おかしな記録をはじきます
- デイリーのリプレイ（入力の記録）は 7 日間保存し、怪しい記録を後から確かめられます

## 初めての設置（1 回だけ・Windows のコマンドプロンプトで）

1. [Cloudflare](https://dash.cloudflare.com/sign-up) で無料アカウントを作る（メールアドレスとパスワードだけ）
2. このフォルダで：
   ```bash
   cd server
   npm install
   npx wrangler login              # ブラウザが開くので「許可」を押す
   npx wrangler d1 create rule-houkai
   ```
3. 表示された `database_id = "…"` を、`wrangler.toml` の `database_id` に貼り付けて保存
4. 続けて：
   ```bash
   npm run db:init                 # 表（テーブル）を作る
   npm run deploy                  # サーバーを公開
   ```
5. 最後に表示される `https://rule-houkai-ranking.<あなたの名前>.workers.dev` が、サーバーの住所（URL）です
6. ブラウザで `<URL>/health` を開き、`{"ok":true}` と出れば成功

## アプリにつなぐ

GitHub のリポジトリ → **Settings → Secrets and variables → Actions → Variables** タブ →「New repository variable」

| 名前 | 値 |
|---|---|
| `RANKING_URL` | 手順 5 の URL（最後の `/` は付けない） |

登録したら、Actions で PWA・Android・iOS を作り直すと、アプリにオンラインランキングが出ます。
（登録していない間は、アプリに「準備中」と表示されます）

手元のパソコンで試すときは、`npm run web` の前に `set EXPO_PUBLIC_RANKING_URL=<URL>`（PowerShell は `$env:EXPO_PUBLIC_RANKING_URL="<URL>"`）。

## 更新するとき

`server/src` や `src/game` を変えたら `cd server && npm run deploy`。
GitHub の Secrets に `CLOUDFLARE_API_TOKEN` と `CLOUDFLARE_ACCOUNT_ID` を入れておくと、
`.github/workflows/deploy-ranking.yml` が main への push で自動で公開します（任意）。
API トークンは Cloudflare の「My Profile → API Tokens → Create Token →『Edit Cloudflare Workers』テンプレート」で作れます。

## 怪しい記録を消すとき

```bash
npx wrangler d1 execute rule-houkai --remote --command "SELECT player_id, board, value FROM scores ORDER BY value DESC LIMIT 20"
npx wrangler d1 execute rule-houkai --remote --command "DELETE FROM scores WHERE player_id = '<消したい ID>'"
```

## 不正対策を強くするとき（有料・要相談）

`wrangler.toml` の `VERIFY_REPLAY = "1"` にすると、デイリーの記録をサーバーで最初から再生して確かめます。
1 回あたり数十ミリ秒の CPU 時間を使うため、無料プランの上限（1 回 10 ミリ秒）を超えます。Workers Paid（月 5 ドル〜）が必要です。
