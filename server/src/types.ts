/** Cloudflare D1 のうち、このサーバーが使う部分だけの型（テストでは node:sqlite で同じ形を作る） */
export interface D1Result<T = unknown> {
  results: T[];
}
export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<unknown>;
}
export interface D1Database {
  prepare(sql: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<unknown[]>;
}

export type Env = {
  DB: D1Database;
  /** "1" にすると、デイリーの記録をサーバーで再生して確かめる（CPU 時間が必要。有料プラン向け） */
  VERIFY_REPLAY?: string;
};
