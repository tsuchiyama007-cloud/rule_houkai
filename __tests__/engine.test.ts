import { BEHAVIORS, type BehaviorId } from '../src/data/behaviors';
import { ENEMIES, OBSTACLES } from '../src/data/entities';
import { HEALTH, PLAYER, STAGE, STEP, difficultyAt } from '../src/game/config';
import { createGame, step } from '../src/game/engine';
import { computeScore } from '../src/game/score';
import { spawnEnemy, spawnObstacle, laneCenter } from '../src/game/spawner';
import { NO_INPUT, type GameInput, type GameState } from '../src/game/types';

/** ルール変更なしのゲーム（Phase 1 の基本動作の確認用） */
const plain = (seed: number) => {
  const s = createGame(seed);
  s.rules.nextDrawAt = Infinity;
  s.behavior.triggered = Object.keys(BEHAVIORS) as BehaviorId[]; // 行動反応も出さない
  return s;
};
const run = (s: GameState, sec: number, input: GameInput = NO_INPUT) => {
  const n = Math.round(sec / STEP);
  for (let i = 0; i < n; i++) step(s, input);
  return s;
};
const clearHazards = (s: GameState) => {
  s.enemies.forEach((e) => (e.active = false));
  s.obstacles.forEach((o) => (o.active = false));
};

describe('プレイヤー移動', () => {
  test('右へ動き、画面の端で止まる', () => {
    const s = plain(1);
    run(s, 3, { ...NO_INPUT, moveAxis: 1 });
    expect(s.player.x).toBe(PLAYER.maxX);
    run(s, 3, { ...NO_INPUT, moveAxis: -1 });
    expect(s.player.x).toBe(PLAYER.minX);
  });

  test('ドラッグした分だけ、最高速度で追いかけて動く', () => {
    const s = plain(1);
    const start = s.player.x;
    step(s, { ...NO_INPUT, dragActive: true, dragDx: 100 });
    expect(s.player.x - start).toBeCloseTo(PLAYER.maxSpeed * STEP);
    run(s, 1, { ...NO_INPUT, dragActive: true, dragDx: 0 });
    expect(s.player.x).toBeCloseTo(start + 100);
    step(s, NO_INPUT);
    expect(s.player.dragTarget).toBeNull();
  });
});

describe('攻撃', () => {
  test('押すと弾が出て、クールダウン中は出ない', () => {
    const s = plain(1);
    step(s, { ...NO_INPUT, attackPressed: 1 });
    expect(s.stats.attacks).toBe(1);
    step(s, { ...NO_INPUT, attackPressed: 1 });
    expect(s.stats.attacks).toBe(1);
  });

  test('ザコは 1 発、部長は 3 発で倒れる', () => {
    const s = plain(1);
    const lane = 2;
    spawnEnemy(s, 'bucho', lane);
    const e = s.enemies.find((x) => x.active)!;
    e.y = 300;
    s.player.x = laneCenter(lane);
    for (let i = 0; i < 2; i++) {
      step(s, { ...NO_INPUT, attackPressed: 1 });
      run(s, 0.5);
      e.y = 300;
    }
    expect(e.active).toBe(true);
    step(s, { ...NO_INPUT, attackPressed: 1 });
    run(s, 0.5);
    expect(e.active).toBe(false);
    expect(s.stats.kills).toBe(1);
    expect(ENEMIES.zako.hp).toBe(1);
  });

  test('壊せない段ボールは弾を止める', () => {
    const s = plain(1);
    spawnObstacle(s, 2);
    const o = s.obstacles.find((x) => x.active)!;
    o.y = 300;
    s.player.x = laneCenter(2);
    step(s, { ...NO_INPUT, attackPressed: 1 });
    run(s, 0.5);
    expect(o.active).toBe(true);
    expect(s.bullets.some((b) => b.active)).toBe(false);
    expect(OBSTACLES.box.breakable).toBe(false);
  });
});

describe('HP と無敵時間', () => {
  const hitOnce = (s: GameState) => {
    spawnObstacle(s, 2);
    const o = s.obstacles.find((x) => x.active && x.lane === 2)!;
    s.player.x = laneCenter(2);
    o.y = PLAYER.y;
    step(s, NO_INPUT);
  };

  test('ぶつかると HP が 1 減り、1.2 秒は無敵', () => {
    const s = plain(1);
    hitOnce(s);
    expect(s.player.hp).toBe(HEALTH.max - 1);
    run(s, HEALTH.invincibleSec - 0.1, NO_INPUT);
    // 段ボールに重なったままでも、無敵中は減らない
    s.obstacles.forEach((o) => (o.y = PLAYER.y));
    step(s, NO_INPUT);
    expect(s.player.hp).toBe(HEALTH.max - 1);
  });

  test('HP が 0 でゲームオーバーになり、その後は進まない', () => {
    const s = plain(1);
    for (let i = 0; i < HEALTH.max; i++) {
      clearHazards(s);
      s.player.invincibleLeft = 0;
      hitOnce(s);
    }
    expect(s.player.hp).toBe(0);
    expect(s.status).toBe('gameover');
    const t = s.tick;
    step(s, NO_INPUT);
    expect(s.tick).toBe(t);
  });
});

describe('ゴールとスコア', () => {
  test('基本速度で 120 秒進むとクリアする', () => {
    const s = plain(7);
    const n = Math.round(120 / STEP);
    for (let i = 0; i < n + 5 && s.status === 'playing'; i++) {
      clearHazards(s);
      step(s, NO_INPUT);
    }
    expect(s.status).toBe('cleared');
    expect(s.endedAt).toBeCloseTo(STAGE.goalDistance / STAGE.scrollSpeed, 1);
  });

  test('§14 の式で計算する', () => {
    const s = plain(1);
    s.status = 'cleared';
    s.endedAt = 120.4;
    s.stats.kills = 7;
    s.player.hp = 2;
    expect(computeScore(s)).toEqual({ survival: 1200, kills: 350, rules: 0, clear: 1000, hp: 400, total: 2950 });
    s.status = 'gameover';
    s.player.hp = 0;
    expect(computeScore(s).total).toBe(1200 + 350);
  });

  test('難易度は 15 秒ごとに上がり、8 で止まる（§8-1）', () => {
    expect([0, 15, 30, 59, 90, 105, 120].map(difficultyAt)).toEqual([1, 2, 3, 4, 7, 8, 8]);
  });
});

describe('シードの再現性（§12）', () => {
  const play = (seed: number) => {
    const s = createGame(seed);
    for (let i = 0; i < 60 * 60; i++) {
      const input = { ...NO_INPUT, moveAxis: Math.sin(i / 50), attackPressed: i % 20 === 0 ? 1 : 0 };
      step(s, input);
    }
    return JSON.stringify({ e: s.enemies, o: s.obstacles, p: s.player, st: s.stats, st2: s.status, r: s.rules });
  };
  test('同じシード・同じ入力なら同じ展開', () => {
    expect(play(123)).toBe(play(123));
  });
  test('違うシードなら違う展開', () => {
    expect(play(123)).not.toBe(play(456));
  });
});

describe('安全装置（§10）', () => {
  test('開始 2 秒は何も出ない', () => {
    const s = run(plain(3), STAGE.safeStartSec - STEP);
    expect(s.enemies.some((e) => e.active) || s.obstacles.some((o) => o.active)).toBe(false);
  });

  test('自機の行で、5 列のうち 2 列以上が必ず空いている（ルールあり・100 シード × 最後まで）', () => {
    let worst = 0;
    let rulesSeen = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const s = createGame(seed);
      while (s.status === 'playing') {
        s.player.invincibleLeft = 999; // 当たらない状態で最後まで流す
        step(s, NO_INPUT);
        const py = s.player.y;
        const sc = s.fx.enemyScale;
        const lanes = new Set<number>(s.mods.holeLanes);
        for (const e of s.enemies) {
          const k = ENEMIES[e.kind];
          if (e.active && !e.friendly && Math.abs(e.y - py) * 2 < k.hitH * sc + PLAYER.hitH) lanes.add(e.lane);
        }
        for (const o of s.obstacles) {
          const k = OBSTACLES[o.kind];
          if (o.active && Math.abs(o.y - py) * 2 < k.hitH + PLAYER.hitH) lanes.add(o.lane);
        }
        worst = Math.max(worst, lanes.size);
      }
      rulesSeen += s.rules.history.length;
    }
    expect(rulesSeen).toBeGreaterThan(100 * 5);
    expect(worst).toBeLessThanOrEqual(STAGE.maxFilledLanes);
  });
});
