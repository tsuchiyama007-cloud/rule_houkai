-- オンラインランキングのデータベース（Cloudflare D1 / SQLite）
-- 個人情報は持たない：端末ごとのランダムな ID と、そこから作った自動ニックネームだけ

CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,              -- 端末ごとのランダムな ID
  nickname TEXT NOT NULL,           -- 自動ニックネーム（サーバーで作る）
  created_at TEXT NOT NULL,
  last_submit_at INTEGER NOT NULL DEFAULT 0  -- 連投制限用（ミリ秒）
);

-- 各ランキングの「その人のベスト」だけを 1 行で持つ
CREATE TABLE IF NOT EXISTS scores (
  player_id TEXT NOT NULL,
  board TEXT NOT NULL,              -- score / time / rules / daily
  period TEXT NOT NULL,             -- all（全期間）または YYYY-MM-DD（デイリー）
  value REAL NOT NULL,
  at TEXT NOT NULL,                 -- 記録した日時（ISO）
  replay TEXT,                      -- デイリーのベストの入力記録（後から確かめる用）
  verified INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, board, period)
);

CREATE INDEX IF NOT EXISTS idx_scores_board ON scores (board, period, value);
