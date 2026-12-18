/**
 * オンラインランキングのサーバーのテスト。Cloudflare D1 の代わりに Node.js の SQLite（node:sqlite）で
 * 本物と同じ SQL（server/schema.sql）を動かす。
 */
import * as fs from 'fs';
import * as path from 'path';
import { newPlayerId, nicknameFor, PLAYER_ID_RE } from '../src/data/nickname';
import { dailyAbility, dailyKey, dailySeed } from '../src/game/daily';
import { createGame, step } from '../src/game/engine';
import { ReplayRecorder } from '../src/game/replay';
import { computeScore } from '../src/game/score';
import { NO_INPUT } from '../src/game/types';
import { cleanup, handle, LIMITS, type SubmitBody } from '../server/src/index';
import type { D1Database, D1PreparedStatement, Env } from '../server/src/types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require('node:sqlite');

function fakeD1(): D1Database {
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(path.join(__dirname, '../server/schema.sql'), 'utf8'));
  const prepare = (sql: string): D1PreparedStatement => {
    let args: unknown[] = [];
    const st: D1PreparedStatement = {
      bind: (...v: unknown[]) => {
        args = v;
        return st;
      },
      first: async <T,>() => (db.prepare(sql).get(...args) ?? null) as T | null,
      all: async <T,>() => ({ results: db.prepare(sql).all(...args) as T[] }),
      run: async () => db.prepare(sql).run(...args),
    };
    return st;
  };
  return { prepare, batch: async (list) => Promise.all(list.map((s) => s.run())) };
}

const NOW = new Date('2026-12-18T06:00:00Z'); // 日本時間 15 時
const at = (sec: number) => new Date(NOW.getTime() + sec * 1000);
const post = (env: Env, body: unknown, when = NOW) =>
  handle(new Request('https://x/scores', { method: 'POST', body: JSON.stringify(body) }), env, when).then(async (r) => ({
    status: r.status,
    json: (await r.json()) as any,
  }));
const get = (env: Env, q: string, when = NOW) =>
  handle(new Request(`https://x/leaderboard?${q}`), env, when).then(async (r) => ({ status: r.status, json: (await r.json()) as any }));

let seq = 1;
const pid = () => newPlayerId(() => ((seq = (seq * 16807) % 2147483647) / 2147483647));
const normal = (playerId: string, score: number, o: Partial<SubmitBody> = {}): SubmitBody => ({
  playerId,
  mode: 'normal',
  score,
  clearSec: null,
  rulesSurvived: 0,
  ...o,
});

/** 本物のデイリーを 1 回遊んで、記録とスコアを作る */
function dailyPlay(key: string) {
  const ability = dailyAbility(key);
  const s = createGame(dailySeed(key), { ability });
  const rec = new ReplayRecorder(dailySeed(key), { ability });
  while (s.status === 'playing') {
    // ドラッグし続ける（入力が毎フレーム変わる＝記録がいちばん大きくなる操作）
    const input = { ...NO_INPUT, dragActive: true, dragDx: Math.round(Math.sin(s.tick / 7) * 40) / 8, attackPressed: s.tick % 15 === 0 ? 1 : 0 };
    rec.push(input);
    step(s, input);
  }
  return { replay: rec.log(), score: computeScore(s).total };
}

describe('自動ニックネーム', () => {
  test('同じ ID なら同じ名前、形は「〇〇の△△ #1234」', () => {
    const id = pid();
    expect(PLAYER_ID_RE.test(id)).toBe(true);
    expect(nicknameFor(id)).toBe(nicknameFor(id));
    expect(nicknameFor(id)).toMatch(/^.+ #\d{4}$/);
    const names = new Set(Array.from({ length: 200 }, () => nicknameFor(pid())));
    expect(names.size).toBeGreaterThan(190);
  });
});

describe('サーバー：記録の送信とランキング', () => {
  test('送ると自動ニックネームで載り、その人のベストだけ残る', async () => {
    const env: Env = { DB: fakeD1() };
    const a = pid();
    const b = pid();
    let r = await post(env, { ...normal(a, 1500), nickname: 'あやしい名前' });
    expect(r.status).toBe(200);
    expect(r.json.nickname).toBe(nicknameFor(a)); // 送った名前は使わない
    expect(r.json.ranks).toEqual({ score: 1 });
    r = await post(env, normal(b, 2500, { clearSec: 118.456, rulesSurvived: 6 }), at(1));
    expect(r.json.ranks).toEqual({ score: 1, time: 1, rules: 1 });
    // a の低い記録はベストを下げない・高い記録は更新する
    await post(env, normal(a, 900), at(20));
    let lb = await get(env, `board=score&playerId=${a}`);
    expect(lb.json.entries.map((e: any) => [e.nickname, e.value])).toEqual([
      [nicknameFor(b), 2500],
      [nicknameFor(a), 1500],
    ]);
    expect(lb.json.me).toMatchObject({ rank: 2, value: 1500 });
    await post(env, normal(a, 3000), at(40));
    lb = await get(env, `board=score&playerId=${a}`);
    expect(lb.json.me.rank).toBe(1);
    expect(lb.json.total).toBe(2);
    const t = await get(env, 'board=time');
    expect(t.json.entries[0].value).toBe(118.46);
  });

  test('最速は小さいほど上、同じ値は先に出した方が上', async () => {
    const env: Env = { DB: fakeD1() };
    const ids = [pid(), pid(), pid()];
    await post(env, normal(ids[0], 2000, { clearSec: 120 }), at(0));
    await post(env, normal(ids[1], 2000, { clearSec: 115 }), at(1));
    await post(env, normal(ids[2], 2000, { clearSec: 120 }), at(2));
    const lb = await get(env, `board=time&playerId=${ids[2]}`);
    expect(lb.json.entries.map((e: any) => e.value)).toEqual([115, 120, 120]);
    expect(lb.json.entries[1].nickname).toBe(nicknameFor(ids[0]));
    expect(lb.json.me.rank).toBe(3);
  });

  test('おかしな値・連投ははじく', async () => {
    const env: Env = { DB: fakeD1() };
    const a = pid();
    expect((await post(env, normal('not-an-id', 100))).status).toBe(400);
    expect((await post(env, normal(a, LIMITS.maxScore + 1))).status).toBe(400);
    expect((await post(env, normal(a, 100.5))).status).toBe(400);
    expect((await post(env, normal(a, 100, { clearSec: 10 }))).status).toBe(400);
    expect((await post(env, normal(a, 100), at(0))).status).toBe(200);
    expect((await post(env, normal(a, 200), at(5))).status).toBe(429); // 10 秒以内
    expect((await post(env, normal(a, 200), at(11))).status).toBe(200);
    const big = { ...normal(a, 1), pad: 'x'.repeat(LIMITS.maxBodyBytes) };
    expect((await post(env, big, at(30))).status).toBe(413);
    expect((await get(env, 'board=hack')).status).toBe(400);
  });

  test('デイリー：その日のシード・能力の記録だけ受け付け、日ごとに分かれる', async () => {
    const env: Env = { DB: fakeD1() };
    const key = dailyKey(NOW);
    const play = dailyPlay(key);
    const a = pid();
    const body: SubmitBody = { playerId: a, mode: 'daily', dailyKey: key, score: play.score, clearSec: null, rulesSurvived: 0, replay: play.replay };
    const r = await post(env, body);
    expect(r.status).toBe(200);
    expect(r.json.ranks.daily).toBe(1);
    // 別の日の記録を今日として送る・古い日付は受け付けない
    expect((await post(env, { ...body, replay: { ...play.replay, seed: 123 } }, at(20))).json.error).toBe('replay mismatch');
    expect((await post(env, { ...body, dailyKey: '2026-12-01' }, at(40))).json.error).toBe('bad dailyKey');
    const lb = await get(env, `board=daily&period=${key}&playerId=${a}`);
    expect(lb.json.entries).toHaveLength(1);
    expect(lb.json.me.rank).toBe(1);
    expect((await get(env, 'board=daily&period=2026-12-17')).json.entries).toHaveLength(0);
    expect(JSON.stringify(body).length).toBeLessThan(LIMITS.maxBodyBytes); // ずっとドラッグしても送れる大きさ
    // 7 日たつとリプレイだけ消える（記録は残る）
    await cleanup(env, new Date(NOW.getTime() + 8 * 86400 * 1000));
    const row = await env.DB.prepare('SELECT replay, value FROM scores WHERE board = ?').bind('daily').first<{ replay: string | null; value: number }>();
    expect(row).toEqual({ replay: null, value: play.score });
  });

  test('VERIFY_REPLAY=1 なら、リプレイを再生してスコアを確かめる（改ざんははじく）', async () => {
    const env: Env = { DB: fakeD1(), VERIFY_REPLAY: '1' };
    const key = dailyKey(NOW);
    const play = dailyPlay(key);
    const body: SubmitBody = { playerId: pid(), mode: 'daily', dailyKey: key, score: play.score, clearSec: null, rulesSurvived: 0, replay: play.replay };
    expect((await post(env, { ...body, score: play.score + 1000 })).json.error).toBe('replay rejected');
    expect((await post(env, body, at(20))).status).toBe(200);
  });

  test('CORS とその他', async () => {
    const env: Env = { DB: fakeD1() };
    const o = await handle(new Request('https://x/scores', { method: 'OPTIONS' }), env, NOW);
    expect(o.status).toBe(204);
    expect(o.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect((await handle(new Request('https://x/health'), env, NOW)).status).toBe(200);
    expect((await handle(new Request('https://x/nope'), env, NOW)).status).toBe(404);
  });
});

describe('アプリ側の通信（online.ts）と保存データ版 4', () => {
  test('サーバーの返事を読み、送り直すべき失敗だけ送り直す', async () => {
    process.env.EXPO_PUBLIC_RANKING_URL = 'https://rank.example/';
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const online = require('../src/systems/online') as typeof import('../src/systems/online');
    expect(online.RANKING_URL).toBe('https://rank.example');
    const env: Env = { DB: fakeD1() };
    const realFetch = global.fetch;
    global.fetch = ((input: string, init?: RequestInit) => handle(new Request(input, init), env, NOW)) as typeof fetch;
    try {
      const id = pid();
      const r = await online.submitScore(id, { mode: 'normal', score: 1234, clearSec: null, rulesSurvived: 2 }, '1.0.0');
      expect(r.nickname).toBe(nicknameFor(id));
      const b = await online.fetchBoard('score', null, id);
      expect(b.me?.rank).toBe(1);
      // 値がおかしい（400）→ 送り直さない、連投（429）→ 送り直す
      const bad = await online.submitScore('x', { mode: 'normal', score: 1, clearSec: null, rulesSurvived: 0 }, '1').catch((e) => e);
      expect(online.shouldRetry(bad)).toBe(false);
      const fast = await online.submitScore(id, { mode: 'normal', score: 1, clearSec: null, rulesSurvived: 0 }, '1').catch((e) => e);
      expect(fast.status).toBe(429);
      expect(online.shouldRetry(fast)).toBe(true);
      expect(online.shouldRetry(new TypeError('network'))).toBe(true);
    } finally {
      global.fetch = realFetch;
    }
  });

  test('版 3 までのデータは「まだ聞いていない」状態で始まる', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { migrate } = require('../src/systems/save');
    const m = migrate({ version: 3, highScore: 10 });
    expect(m.online).toEqual({ joined: null, playerId: null, pending: [] });
    expect(migrate({ online: { joined: true, playerId: 'p', pending: new Array(9).fill({}) } }).online.pending).toHaveLength(5);
  });
});
