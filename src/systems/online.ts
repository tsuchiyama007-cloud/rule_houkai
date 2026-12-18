/**
 * オンラインランキングとの通信（サーバーは server/。設置手順は server/README.md）。
 * サーバーの URL はビルド時の EXPO_PUBLIC_RANKING_URL（GitHub の Variables の RANKING_URL）から入る。
 * 未設定なら「準備中」。通信できなくてもゲームは止めない。
 * 送るもの：端末ごとのランダムな ID・スコア・クリアタイム・ルール突破数・（デイリーなら）入力の記録。名前は送らない。
 */
import type { PendingSubmit } from './save';

export const RANKING_URL = (process.env.EXPO_PUBLIC_RANKING_URL ?? '').replace(/\/+$/, '');
export const onlineAvailable = RANKING_URL.length > 0;

export type OnlineBoard = 'score' | 'time' | 'rules' | 'daily';
export type BoardEntry = { rank: number; nickname: string; value: number; at: string };
export type BoardData = {
  board: OnlineBoard;
  period: string;
  total: number;
  entries: BoardEntry[];
  me: { rank: number; value: number; nickname: string } | null;
};
export type SubmitResult = { nickname: string; ranks: Partial<Record<OnlineBoard, number>> };

const TIMEOUT_MS = 8000;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${RANKING_URL}${path}`, { ...init, signal: ctrl.signal });
    const body = (await res.json()) as T & { ok: boolean; error?: string };
    if (!res.ok || !body.ok) throw new OnlineError(res.status, body.error ?? 'error');
    return body;
  } finally {
    clearTimeout(timer);
  }
}

export class OnlineError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
  /** 送り直しても通らない（値がおかしい など）なら false */
  get retryable() {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

export async function submitScore(playerId: string, rec: PendingSubmit, appVersion: string): Promise<SubmitResult> {
  return request<SubmitResult>('/scores', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ playerId, appVersion, ...rec }),
  });
}

export async function fetchBoard(board: OnlineBoard, period: string | null, playerId: string | null): Promise<BoardData> {
  const q = new URLSearchParams({ board, limit: '50' });
  if (period) q.set('period', period);
  if (playerId) q.set('playerId', playerId);
  return request<BoardData>(`/leaderboard?${q}`);
}

/** 送信に失敗したかどうかに関わらず、送り直すべきか */
export function shouldRetry(e: unknown): boolean {
  return !(e instanceof OnlineError) || e.retryable;
}

/** リザルト画面に出す、オンラインランキングの送信状況 */
export type OnlineStatus =
  | { state: 'off' }
  | { state: 'ask' }
  | { state: 'sending' }
  | { state: 'done'; nickname: string; ranks: Partial<Record<OnlineBoard, number>> }
  | { state: 'error' };
