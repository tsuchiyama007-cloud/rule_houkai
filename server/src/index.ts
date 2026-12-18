/**
 * オンラインランキングのサーバー（Cloudflare Workers + D1）。
 *
 *   POST /scores        1 プレイの記録を送る（その人のベストだけ残す）
 *   GET  /leaderboard   ランキングを取る（?board=score|time|rules|daily&period=all|YYYY-MM-DD&playerId=…）
 *   GET  /health        動作確認
 *
 * 不正対策：値の範囲チェック、連投制限（10 秒）、デイリーはシードと能力の一致を確認、
 * VERIFY_REPLAY=1 のときはリプレイを再生してスコアを確かめる（ゲームのロジックをそのまま使う）。
 * 名前は送らせず、端末 ID から自動ニックネームを作る。
 */
import { PLAYER_ID_RE, nicknameFor } from '../../src/data/nickname';
import { dailyAbility, dailyKey, dailySeed, daysBefore } from '../../src/game/daily';
import { verifyReplay, type ReplayLog } from '../../src/game/replay';
import type { D1PreparedStatement, Env } from './types';

export type Board = 'score' | 'time' | 'rules' | 'daily';
const ORDER: Record<Board, 'desc' | 'asc'> = { score: 'desc', time: 'asc', rules: 'desc', daily: 'desc' };

export const LIMITS = {
  /** リプレイを含むため大きめ（2 分間ずっとドラッグし続けても収まる大きさ） */
  maxBodyBytes: 256 * 1024,
  /** デイリーのリプレイを残す日数（データベースの容量を節約） */
  keepReplayDays: 7,
  maxScore: 30000,
  minClearSec: 60,
  maxClearSec: 300,
  maxRules: 40,
  minIntervalMs: 10_000,
  maxListSize: 100,
} as const;

export type SubmitBody = {
  playerId: string;
  mode: 'normal' | 'daily';
  dailyKey?: string;
  score: number;
  clearSec: number | null;
  rulesSurvived: number;
  replay?: ReplayLog;
  appVersion?: string;
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS } });
const fail = (status: number, error: string) => json({ ok: false, error }, status);

const isInt = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isNum = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

/** 送られてきた記録の形と範囲を確かめる。問題があれば理由を返す */
export function validate(b: unknown, now: Date): string | null {
  if (!b || typeof b !== 'object') return 'bad body';
  const x = b as Partial<SubmitBody>;
  if (typeof x.playerId !== 'string' || !PLAYER_ID_RE.test(x.playerId)) return 'bad playerId';
  if (x.mode !== 'normal' && x.mode !== 'daily') return 'bad mode';
  if (!isInt(x.score, 0, LIMITS.maxScore)) return 'bad score';
  if (x.clearSec !== null && !isNum(x.clearSec, LIMITS.minClearSec, LIMITS.maxClearSec)) return 'bad clearSec';
  if (!isInt(x.rulesSurvived, 0, LIMITS.maxRules)) return 'bad rulesSurvived';
  if (x.mode === 'daily') {
    const today = dailyKey(now);
    // 日付をまたいで遊び終えた場合のため、前日も受け付ける
    if (x.dailyKey !== today && x.dailyKey !== daysBefore(today, 1)) return 'bad dailyKey';
    const r = x.replay;
    if (!r || r.v !== 1 || !Array.isArray(r.runs)) return 'missing replay';
    if (r.seed !== dailySeed(x.dailyKey) || r.opts?.ability !== dailyAbility(x.dailyKey)) return 'replay mismatch';
  }
  return null;
}

function upsert(env: Env, playerId: string, board: Board, period: string, value: number, at: string, replay: string | null): D1PreparedStatement {
  const better = ORDER[board] === 'desc' ? 'excluded.value > scores.value' : 'excluded.value < scores.value';
  return env.DB.prepare(
    `INSERT INTO scores (player_id, board, period, value, at, replay) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (player_id, board, period) DO UPDATE SET value = excluded.value, at = excluded.at, replay = excluded.replay
     WHERE ${better}`,
  ).bind(playerId, board, period, value, at, replay);
}

async function rankOf(env: Env, board: Board, period: string, playerId: string): Promise<{ rank: number; value: number } | null> {
  const mine = await env.DB.prepare('SELECT value, at FROM scores WHERE player_id = ? AND board = ? AND period = ?')
    .bind(playerId, board, period)
    .first<{ value: number; at: string }>();
  if (!mine) return null;
  const cmp = ORDER[board] === 'desc' ? '>' : '<';
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM scores WHERE board = ? AND period = ? AND (value ${cmp} ? OR (value = ? AND at < ?))`,
  )
    .bind(board, period, mine.value, mine.value, mine.at)
    .first<{ n: number }>();
  return { rank: (row?.n ?? 0) + 1, value: mine.value };
}

async function submit(req: Request, env: Env, now: Date): Promise<Response> {
  const text = await req.text();
  if (text.length > LIMITS.maxBodyBytes) return fail(413, 'too large');
  let body: SubmitBody;
  try {
    body = JSON.parse(text);
  } catch {
    return fail(400, 'bad json');
  }
  const err = validate(body, now);
  if (err) return fail(400, err);

  const nowMs = now.getTime();
  const at = now.toISOString();
  const nickname = nicknameFor(body.playerId);
  const player = await env.DB.prepare('SELECT last_submit_at FROM players WHERE id = ?')
    .bind(body.playerId)
    .first<{ last_submit_at: number }>();
  if (player && nowMs - player.last_submit_at < LIMITS.minIntervalMs) return fail(429, 'too many requests');

  if (body.mode === 'daily' && env.VERIFY_REPLAY === '1' && !verifyReplay(body.replay!, body.score)) {
    return fail(400, 'replay rejected');
  }

  const stmts: D1PreparedStatement[] = [
    env.DB.prepare(
      `INSERT INTO players (id, nickname, created_at, last_submit_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET last_submit_at = excluded.last_submit_at`,
    ).bind(body.playerId, nickname, at, nowMs),
  ];
  const boards: [Board, string, number, string | null][] = [];
  if (body.score > 0) boards.push(['score', 'all', body.score, null]);
  if (body.clearSec !== null) boards.push(['time', 'all', Math.round(body.clearSec * 100) / 100, null]);
  if (body.rulesSurvived > 0) boards.push(['rules', 'all', body.rulesSurvived, null]);
  if (body.mode === 'daily') boards.push(['daily', body.dailyKey!, body.score, JSON.stringify(body.replay)]);
  for (const [b, p, v, r] of boards) stmts.push(upsert(env, body.playerId, b, p, v, at, r));
  await env.DB.batch(stmts);

  const ranks: Partial<Record<Board, number>> = {};
  for (const [b, p] of boards) {
    const r = await rankOf(env, b, p, body.playerId);
    if (r) ranks[b] = r.rank;
  }
  return json({ ok: true, nickname, ranks });
}

async function leaderboard(url: URL, env: Env, now: Date): Promise<Response> {
  const board = url.searchParams.get('board') as Board;
  if (!(board in ORDER)) return fail(400, 'bad board');
  const period = board === 'daily' ? (url.searchParams.get('period') ?? dailyKey(now)) : 'all';
  if (board === 'daily' && !/^\d{4}-\d{2}-\d{2}$/.test(period)) return fail(400, 'bad period');
  const limit = Math.min(LIMITS.maxListSize, Math.max(1, Number(url.searchParams.get('limit')) || 50));
  const dir = ORDER[board] === 'desc' ? 'DESC' : 'ASC';
  const { results } = await env.DB.prepare(
    `SELECT p.nickname AS nickname, s.value AS value, s.at AS at FROM scores s JOIN players p ON p.id = s.player_id
     WHERE s.board = ? AND s.period = ? ORDER BY s.value ${dir}, s.at ASC LIMIT ?`,
  )
    .bind(board, period, limit)
    .all<{ nickname: string; value: number; at: string }>();
  const total = await env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE board = ? AND period = ?')
    .bind(board, period)
    .first<{ n: number }>();
  const playerId = url.searchParams.get('playerId');
  let me = null;
  if (playerId && PLAYER_ID_RE.test(playerId)) {
    const r = await rankOf(env, board, period, playerId);
    if (r) me = { ...r, nickname: nicknameFor(playerId) };
  }
  return json({
    ok: true,
    board,
    period,
    total: total?.n ?? 0,
    entries: results.map((e, i) => ({ rank: i + 1, ...e })),
    me,
  });
}

export async function handle(req: Request, env: Env, now: Date = new Date()): Promise<Response> {
  const url = new URL(req.url);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  try {
    if (req.method === 'POST' && url.pathname === '/scores') return await submit(req, env, now);
    if (req.method === 'GET' && url.pathname === '/leaderboard') return await leaderboard(url, env, now);
    if (req.method === 'GET' && url.pathname === '/health') return json({ ok: true });
    return fail(404, 'not found');
  } catch (e) {
    console.error(e);
    return fail(500, 'server error');
  }
}

/** 毎日 1 回：古いデイリーのリプレイを消して容量を空ける（記録そのものは残す） */
export async function cleanup(env: Env, now: Date = new Date()) {
  const oldest = daysBefore(dailyKey(now), LIMITS.keepReplayDays);
  await env.DB.prepare("UPDATE scores SET replay = NULL WHERE board = 'daily' AND period < ? AND replay IS NOT NULL")
    .bind(oldest)
    .run();
}

export default {
  fetch: (req: Request, env: Env) => handle(req, env),
  scheduled: (_event: unknown, env: Env) => cleanup(env),
};
