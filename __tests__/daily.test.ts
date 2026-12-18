import { ABILITY_IDS } from '../src/data/abilities';
import { STEP } from '../src/game/config';
import { dailyAbility, dailyKey, dailySeed, daysBefore, hashSeed, shortDate } from '../src/game/daily';
import { createGame, step } from '../src/game/engine';
import { applyPlay, insertRank, type PlayRecord } from '../src/game/progress';
import { ReplayRecorder, playReplay, verifyReplay } from '../src/game/replay';
import { computeScore } from '../src/game/score';
import { InputController } from '../src/input/controller';
import { NO_INPUT, type GameInput } from '../src/game/types';
import { BOARD_SIZE, DAILY_KEEP_DAYS, migrate, type RankEntry } from '../src/systems/save';

describe('デイリーチャレンジのシード（§12）', () => {
  test('日本時間の日付で切り替わる（日本の 0 時＝UTC 15 時）', () => {
    expect(dailyKey(new Date('2026-12-18T14:59:59Z'))).toBe('2026-12-18');
    expect(dailyKey(new Date('2026-12-18T15:00:00Z'))).toBe('2026-12-19');
    expect(shortDate('2026-01-05')).toBe('1/5');
    expect(daysBefore('2026-03-01', 1)).toBe('2026-02-28');
  });

  test('同じ日は全員同じシード・同じ能力、日が変わると変わる', () => {
    expect(dailySeed('2026-12-18')).toBe(dailySeed('2026-12-18'));
    expect(dailySeed('2026-12-18')).not.toBe(dailySeed('2026-12-19'));
    expect(hashSeed('a')).toBe(0xe40c292c); // FNV-1a の既知の値（実装が変わっていない確認）
    const seen = new Set<string>();
    for (let d = 0; d < 60; d++) seen.add(dailyAbility(daysBefore('2026-12-31', d)));
    expect(seen.size).toBe(ABILITY_IDS.length); // 日替わりで 4 種類とも出る
  });

  test('同じシードなら、同じステージ・同じルール展開', () => {
    const run = () => {
      const s = createGame(dailySeed('2026-12-18'), { ability: dailyAbility('2026-12-18') });
      for (let i = 0; i < 60 / STEP; i++) {
        s.player.shieldLeft = 999;
        step(s, NO_INPUT);
      }
      return JSON.stringify([s.rules.history, s.enemies.map((e) => [e.active, e.kind, e.lane])]);
    };
    expect(run()).toBe(run());
  });
});

describe('リプレイ（入力の記録と再生）', () => {
  /** 人がやりそうな操作を乱数で作る（ドラッグ・キー・攻撃・能力） */
  const humanLike = (tick: number, r: () => number): GameInput => {
    const phase = Math.floor(tick / 50) % 4;
    return {
      moveAxis: phase === 1 ? 1 : phase === 3 ? -1 : 0,
      dragActive: phase === 0,
      dragDx: phase === 0 ? Math.round((r() - 0.5) * 40 * 8) / 8 : 0,
      attackPressed: r() < 0.08 ? 1 : 0,
      attackHeld: phase === 2,
      abilityPressed: tick === 2000 ? 1 : 0,
    };
  };

  test('記録して再生すると、まったく同じ結果になる（10 プレイ）', () => {
    for (let k = 0; k < 10; k++) {
      const seed = 1000 + k;
      let x = k + 1;
      const r = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
      const s = createGame(seed, { ability: 'badge' });
      const rec = new ReplayRecorder(seed, { ability: 'badge' });
      while (s.status === 'playing') {
        const input = humanLike(s.tick, r);
        rec.push(input);
        step(s, input);
      }
      const log = JSON.parse(JSON.stringify(rec.log()));
      const again = playReplay(log);
      expect(again.status).toBe(s.status);
      expect(again.endedAt).toBe(s.endedAt);
      expect(computeScore(again)).toEqual(computeScore(s));
      expect(verifyReplay(log, computeScore(s).total)).toBe(true);
      expect(verifyReplay(log, computeScore(s).total + 50)).toBe(false); // 改ざんしたスコアは通らない
      expect(log.runs.length).toBeLessThan(s.tick); // まとめて記録されている
    }
  });

  test('ドラッグの移動量は 1/8 単位に丸め、端数は持ち越す（合計は変わらない）', () => {
    const c = new InputController();
    c.worldPerPixel = 0.37;
    c.pointerDown('a', 100, 300);
    let total = 0;
    for (let i = 1; i <= 50; i++) {
      c.pointerMove('a', 100 + i * 1.3);
      const dx = c.take().dragDx;
      expect(dx * 8).toBe(Math.round(dx * 8));
      total += dx;
    }
    expect(Math.abs(total - 50 * 1.3 * 0.37)).toBeLessThanOrEqual(1 / 16); // 残りは端数として持ち越し中
  });
});

describe('端末内ランキング（§11-4）', () => {
  const e = (value: number, at = ''): RankEntry => ({ value, at, character: 'salaryman', daily: false });

  test('大きい順・小さい順に入り、10 件まで。同点は先に取った方が上', () => {
    let list: RankEntry[] = [];
    for (const v of [500, 900, 700]) list = insertRank(list, e(v), 'desc').list;
    expect(list.map((x) => x.value)).toEqual([900, 700, 500]);
    const r = insertRank(list, e(700, 'new'), 'desc');
    expect(r.rank).toBe(3);
    expect(r.list[1].at).toBe('');
    let times: RankEntry[] = [];
    for (const v of [121, 118, 119.5]) times = insertRank(times, e(v), 'asc').list;
    expect(times.map((x) => x.value)).toEqual([118, 119.5, 121]);
    let full: RankEntry[] = [];
    for (let i = 0; i < 15; i++) full = insertRank(full, e(i * 100), 'desc').list;
    expect(full).toHaveLength(BOARD_SIZE);
    expect(insertRank(full, e(1), 'desc').rank).toBeNull();
  });

  const play = (o: Partial<PlayRecord>): PlayRecord => ({
    cleared: false,
    score: 0,
    clearSec: null,
    stats: {
      kills: 0, attacks: 0, damageTaken: 1, rulesSurvived: 0, enemiesPassed: 0, befriended: 0,
      maxSimultaneousRules: 0, reactions: [], abilityUses: 1, mirrorSec: 0, rulesAtEnd: 0, ruleStarts: {},
    },
    ...o,
  });

  test('1 プレイでスコア・最速・ルール突破のランキングに入り、順位が返る', () => {
    const base = migrate(null);
    let r = applyPlay(base, play({ score: 3000, cleared: true, clearSec: 119, hpLeft: 2, stats: { ...play({}).stats!, rulesSurvived: 7 } }));
    expect(r.ranks).toEqual({ score: 1, time: 1, rules: 1 });
    r = applyPlay(r.save, play({ score: 1000 }));
    expect(r.ranks).toEqual({ score: 2, time: null, rules: null });
  });

  test('デイリー：その日のベスト・挑戦回数・ベスト時の記録。30 日より前は消える', () => {
    let s = migrate(null);
    const log = { v: 1 as const, seed: 1, opts: {}, runs: [] };
    let r = applyPlay(s, play({ score: 800, dailyKey: '2026-12-18', replay: log }));
    expect(r.daily).toEqual({ key: '2026-12-18', best: 800, attempts: 1, newBest: true });
    r = applyPlay(r.save, play({ score: 500, dailyKey: '2026-12-18', replay: { ...log, seed: 2 } }));
    expect(r.daily).toEqual({ key: '2026-12-18', best: 800, attempts: 2, newBest: false });
    expect(r.save.daily['2026-12-18'].bestReplay?.seed).toBe(1);
    expect(r.save.leaderboards.score[0].daily).toBe(true);
    s = r.save;
    s = applyPlay(s, play({ score: 100, dailyKey: daysBefore('2026-12-18', 5) })).save;
    const later = daysBefore('2026-12-18', -DAILY_KEEP_DAYS);
    s = applyPlay(s, play({ score: 100, dailyKey: later })).save;
    expect(Object.keys(s.daily).sort()).toEqual([later]);
  });

  test('版 2 のデータは、ハイスコアと最速クリアをランキングの 1 件目として引き継ぐ', () => {
    const m = migrate({ version: 2, highScore: 4200, bestClearSec: 117.2, clears: 3, gameOvers: 1 });
    expect(m.leaderboards.score.map((x) => x.value)).toEqual([4200]);
    expect(m.leaderboards.time.map((x) => x.value)).toEqual([117.2]);
    expect(m.daily).toEqual({});
  });
});
