import { ABILITY_VALUES } from '../src/data/abilities';
import { BEHAVIORS, BEHAVIOR_LIMITS, REACTION_LIMITS, type BehaviorId } from '../src/data/behaviors';
import { RULES, type RuleId } from '../src/data/rules';
import { HEALTH, PLAYER, STEP } from '../src/game/config';
import { recentDamageCount, tuneDifficulty } from '../src/game/difficulty';
import { createGame, step, type GameOptions } from '../src/game/engine';
import { WARNING_SEC, reactionStatus } from '../src/game/rules/manager';
import { laneCenter, spawnEnemy, spawnObstacle } from '../src/game/spawner';
import { NO_INPUT, type GameInput, type GameState } from '../src/game/types';

/** 検知された行動の記録（候補はすぐ見送られることがあるので、イベントで見る） */
const seen = new WeakMap<GameState, Set<BehaviorId>>();
const stepLog = (s: GameState, input: GameInput) => {
  step(s, input);
  for (const ev of s.events) if (ev.type === 'behavior') {
    if (!seen.has(s)) seen.set(s, new Set());
    seen.get(s)!.add(ev.id);
  }
};
const run = (s: GameState, sec: number, input: GameInput | ((s: GameState) => GameInput) = NO_INPUT) => {
  for (let i = 0; i < Math.round(sec / STEP); i++) stepLog(s, typeof input === 'function' ? input(s) : input);
  return s;
};
/** 無限ループを防ぐ上限つきの while */
const until = (s: GameState, done: () => boolean, input: (s: GameState) => GameInput = () => NO_INPUT, maxSec = 200) => {
  for (let i = 0; i < maxSec / STEP && !done(); i++) stepLog(s, input(s));
  expect(done()).toBe(true);
};
const clearHazards = (s: GameState) => {
  s.enemies.forEach((e) => (e.active = false));
  s.obstacles.forEach((o) => (o.active = false));
};
/** ランダムのルール抽選を止めたゲーム（行動反応だけを見る） */
const reactiveGame = (seed = 1, opts: GameOptions = {}) => {
  const s = createGame(seed, opts);
  s.rules.nextDrawAt = Infinity;
  return s;
};
/** 目印（テストの読みやすさのため。監視は全部の行動を見ている） */
const only = (_s: GameState, _id: BehaviorId) => undefined;
const detected = (s: GameState, id: BehaviorId) => seen.get(s)?.has(id) ?? false;
/** 左右に少しずつ動く（滞在・同じ方向の検知を避ける） */
const wiggle = (s: GameState): GameInput => ({ ...NO_INPUT, moveAxis: Math.floor(s.elapsed / 1.5) % 2 ? 1 : -1 });

describe('BehaviorMonitor（§7-1 の検知）', () => {
  test('攻撃連打：5 秒間に 8 回', () => {
    const s = reactiveGame();
    only(s, 'mash');
    for (let i = 0; i < 7; i++) run(s, 0.5, (g) => ({ ...wiggle(g), attackPressed: g.tick % 30 === 0 ? 1 : 0 }));
    // 3.5 秒で 7 回 → まだ
    expect(detected(s, 'mash')).toBe(false);
    run(s, 0.5, (g) => ({ ...wiggle(g), attackPressed: g.tick % 30 === 0 ? 1 : 0 }));
    expect(detected(s, 'mash')).toBe(true);
  });

  test('ゆっくり押す（5 秒に 7 回以下）なら反応しない', () => {
    const s = reactiveGame();
    only(s, 'mash');
    run(s, 20, (g) => ({ ...wiggle(g), attackPressed: g.tick % 45 === 0 ? 1 : 0 }));
    expect(detected(s, 'mash')).toBe(false);
  });

  test('同じ場所に 6 秒以上', () => {
    const s = reactiveGame();
    only(s, 'camping');
    run(s, BEHAVIOR_LIMITS.camping.sec - 0.2);
    expect(detected(s, 'camping')).toBe(false);
    run(s, 0.3);
    expect(detected(s, 'camping')).toBe(true);
  });

  test('同じ方向へ 4 秒以上（壁で止まったら途切れる）', () => {
    const s = reactiveGame();
    only(s, 'oneWay');
    s.player.x = PLAYER.minX;
    run(s, 0.9, { ...NO_INPUT, moveAxis: 1 }); // 右へ 0.9 秒（壁まで約 1 秒）
    run(s, 0.9, { ...NO_INPUT, moveAxis: -1 });
    expect(detected(s, 'oneWay')).toBe(false);
    s.player.x = PLAYER.minX;
    run(s, 0.1);
    // ドラッグでゆっくり右へ 4 秒
    run(s, BEHAVIOR_LIMITS.oneWay.sec + 0.1, { ...NO_INPUT, dragActive: true, dragDx: 1 });
    expect(detected(s, 'oneWay')).toBe(true);
  });

  test('敵を連続撃破：8 秒間に 5 体', () => {
    const s = reactiveGame();
    only(s, 'killStreak');
    for (let i = 0; i < 5; i++) {
      clearHazards(s);
      spawnEnemy(s, 'zako', 2);
      s.enemies.find((e) => e.active)!.y = 300;
      s.player.x = laneCenter(2);
      s.player.attackCooldown = 0;
      stepLog(s, { ...NO_INPUT, attackPressed: 1 });
      run(s, 0.6, wiggle);
      s.player.x = laneCenter(2);
    }
    expect(s.stats.kills).toBe(5);
    expect(detected(s, 'killStreak')).toBe(true);
  });

  test('敵を倒さず回避：10 秒間撃破なしで 3 体以上やり過ごす', () => {
    const s = reactiveGame();
    only(s, 'pacifist');
    s.player.shieldLeft = 999;
    run(s, 12, wiggle);
    expect(s.stats.kills).toBe(0);
    expect(s.stats.enemiesPassed).toBeGreaterThanOrEqual(3);
    expect(detected(s, 'pacifist')).toBe(true);
  });

  test('特殊能力連発：10 秒間に 2 回押す（使い切った後も数える）', () => {
    const s = reactiveGame(1, { ability: 'badge' });
    only(s, 'abilitySpam');
    stepLog(s, { ...NO_INPUT, abilityPressed: 1 });
    run(s, 5, wiggle);
    expect(detected(s, 'abilitySpam')).toBe(false);
    stepLog(s, { ...NO_INPUT, abilityPressed: 1 });
    expect(detected(s, 'abilitySpam')).toBe(true);
  });

  test('監視は候補を知らせるだけで、直接ルールを発動しない（6-3）', () => {
    const s = reactiveGame();
    only(s, 'camping');
    // 15 秒前は行動反応を出さない
    run(s, 7);
    expect(detected(s, 'camping')).toBe(true);
    expect(s.behavior.candidates.map((c) => c.id)).toContain('camping');
    expect(s.rules.pending).toBeNull();
    expect(s.rules.active).toHaveLength(0);
  });
});

describe('行動反応の制限（§7-2）', () => {
  test('反応する前に約 2 秒の予告があり、予告にきっかけの行動が付く', () => {
    const s = reactiveGame();
    s.player.shieldLeft = 999;
    run(s, 15);
    let warnAt = -1;
    let reason: BehaviorId | undefined;
    until(s, () => s.rules.active.length > 0, (g) => {
      for (const ev of g.events) if (ev.type === 'ruleWarning') warnAt = g.elapsed;
      if (g.rules.pending) reason = g.rules.pending.reason;
      return NO_INPUT;
    });
    // 何もしないで立っている → 「滞在」か「倒さず回避」に反応する
    expect(['camping', 'pacifist']).toContain(reason);
    expect(s.rules.active[0].id).toBe(BEHAVIORS[reason!].rule);
    expect(s.elapsed - warnAt).toBeCloseTo(WARNING_SEC, 5);
    expect(s.stats.reactions).toEqual([reason]);
  });

  test('1 プレイ最大 3 回・同じ反応は 1 回・間隔は 12 秒以上', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = reactiveGame(seed);
      const starts: number[] = [];
      // 何もせず、ときどき連打（滞在・回避・連打が何度も起きる）
      for (let i = 0; i < 200 / STEP && s.status === 'playing'; i++) {
        s.player.shieldLeft = 999;
        step(s, { ...NO_INPUT, attackPressed: s.tick % 20 === 0 ? 1 : 0 });
        for (const ev of s.events) if (ev.type === 'ruleWarning') starts.push(s.elapsed);
      }
      expect(s.stats.reactions.length).toBeLessThanOrEqual(REACTION_LIMITS.maxPerPlay);
      expect(new Set(s.stats.reactions).size).toBe(s.stats.reactions.length);
      expect(s.stats.reactions.length).toBeGreaterThanOrEqual(2);
      for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeGreaterThanOrEqual(12 - 1e-6);
      expect(starts[0]).toBeGreaterThanOrEqual(REACTION_LIMITS.startAfterSec);
    }
  });

  test('HP 1 のときは危険な反応（★3：床消失）を延期し、発動中の同じルールにも重ねない', () => {
    const s = reactiveGame();
    run(s, 16, wiggle);
    // 途中で起きた反応はなかったことにして、条件だけを確かめる
    s.behavior.triggered = [];
    s.behavior.lastReactionAt = -Infinity;
    s.rules.pending = null;
    s.rules.active = [];
    s.player.hp = 1;
    expect(RULES.floor.stars).toBe(3);
    expect(reactionStatus(s, 'camping')).toBe('wait');
    s.player.hp = 3;
    expect(reactionStatus(s, 'camping')).toBe('ok');
    s.rules.active.push({ id: 'mirror', startedAt: s.elapsed, endsAt: s.elapsed + 8, params: {} });
    expect(reactionStatus(s, 'oneWay')).toBe('wait'); // 左右反転が発動中
    s.behavior.triggered.push('oneWay');
    expect(reactionStatus(s, 'oneWay')).toBe('drop'); // 1 プレイ 1 回
  });

  test('行動反応を出しても、自機の行で 2 列以上が必ず空く（30 シード）', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = createGame(seed);
      for (let i = 0; i < 200 / STEP && s.status === 'playing'; i++) {
        s.player.shieldLeft = 999;
        step(s, NO_INPUT);
        const lanes = new Set<number>(s.mods.holeLanes);
        for (const e of s.enemies) if (e.active && !e.friendly && Math.abs(e.y - s.player.y) < 40) lanes.add(e.lane);
        for (const o of s.obstacles) if (o.active && Math.abs(o.y - s.player.y) < 40) lanes.add(o.lane);
        expect(lanes.size).toBeLessThanOrEqual(3);
      }
    }
  });
});

describe('敵大量発生（行動反応専用ルール）', () => {
  const countSpawns = (swarm: boolean) => {
    const s = swarm ? createGame(3, { forcedRules: ['swarm'] }) : reactiveGame(3);
    s.behavior.triggered = Object.keys(BEHAVIORS) as BehaviorId[];
    run(s, 5.1);
    let n = 0;
    let box = 0;
    for (let i = 0; i < 6 / STEP; i++) {
      s.player.shieldLeft = 999;
      const before = s.enemies.filter((e) => e.active).length + s.obstacles.filter((o) => o.active).length;
      step(s, NO_INPUT);
      const after = s.enemies.filter((e) => e.active).length + s.obstacles.filter((o) => o.active).length;
      if (after > before) n += after - before;
      box += s.obstacles.filter((o) => o.active).length;
    }
    return { n, box };
  };
  test('ザコ社員だけが、ふだんの倍近く出る', () => {
    const normal = countSpawns(false);
    const swarm = countSpawns(true);
    expect(swarm.n).toBeGreaterThan(normal.n * 1.5);
    expect(swarm.box).toBe(0);
  });
});

describe('DifficultyManager（§8-2）', () => {
  test('ふだんは補正なし', () => {
    const s = createGame(1);
    s.elapsed = 20;
    expect(tuneDifficulty(s)).toMatchObject({ mood: 'normal', spawnIntervalMul: 1, star3Mul: 1 });
  });
  test('連続でダメージ・HP 1 → 敵を減らし ★3 を出しにくく', () => {
    const s = createGame(1);
    s.elapsed = 50;
    s.damageTimes = [44, 48];
    s.player.hp = 2;
    expect(recentDamageCount(s)).toBe(2);
    const t = tuneDifficulty(s);
    expect(t.mood).toBe('struggling');
    expect(t.spawnIntervalMul).toBeGreaterThan(1);
    expect(t.star3Mul).toBeLessThan(1);
    s.damageTimes = [];
    s.player.hp = 1;
    expect(tuneDifficulty(s).mood).toBe('struggling');
  });
  test('HP 満タンで 30 秒ノーダメージ → 少しだけ難しく（上げすぎない）', () => {
    const s = createGame(1);
    s.elapsed = 65;
    s.damageTimes = [20];
    const t = tuneDifficulty(s);
    expect(t.mood).toBe('cruising');
    expect(t.star3Mul).toBeGreaterThan(1);
    expect(t.star3Mul).toBeLessThanOrEqual(1.3);
    expect(t.spawnIntervalMul).toBeGreaterThanOrEqual(0.9);
  });
  test('ルールが 2 つ以上重なると敵を少し減らす', () => {
    const s = createGame(1);
    s.elapsed = 20;
    s.rules.active = [
      { id: 'mirror', startedAt: 0, endsAt: 99, params: {} },
      { id: 'turbo', startedAt: 0, endsAt: 99, params: {} },
    ];
    expect(tuneDifficulty(s).spawnIntervalMul).toBeCloseTo(1.1);
  });
  test('苦戦中は ★3 ルールが実際に出にくい（統計）', () => {
    const count = (hurt: boolean) => {
      let hard = 0;
      let all = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const s = createGame(seed);
        s.behavior.triggered = Object.keys(BEHAVIORS) as BehaviorId[];
        for (let i = 0; i < 200 / STEP && s.status === 'playing'; i++) {
          s.player.shieldLeft = 999;
          if (hurt) s.damageTimes = [s.elapsed, s.elapsed];
          step(s, NO_INPUT);
          for (const ev of s.events)
            if (ev.type === 'ruleWarning') {
              all++;
              if (RULES[ev.id].stars === 3) hard++;
            }
        }
      }
      return hard / all;
    };
    expect(count(true)).toBeLessThan(count(false) * 0.75);
  });
});

describe('特殊能力（§3-3）', () => {
  test('無敵社員証：3 秒間ダメージを受けない。1 回だけ', () => {
    const s = reactiveGame(1, { ability: 'badge' });
    only(s, 'mash');
    step(s, { ...NO_INPUT, abilityPressed: 1 });
    expect(s.player.shieldLeft).toBeCloseTo(ABILITY_VALUES.badgeSec - STEP, 5);
    for (let i = 0; i < 2.8 / STEP; i++) {
      spawnObstacle(s, 2);
      s.obstacles.filter((o) => o.active).forEach((o) => (o.y = s.player.y));
      s.player.x = laneCenter(2);
      step(s, NO_INPUT);
    }
    expect(s.player.hp).toBe(HEALTH.max);
    step(s, { ...NO_INPUT, abilityPressed: 1 });
    expect(s.player.abilityUses).toBe(0);
    expect(s.events.some((e) => e.type === 'abilityFailed')).toBe(true);
  });

  test('リセットボタン：残り時間が一番長いルールを解除。ルールがなければ回数を減らさない', () => {
    const s = createGame(1, { ability: 'reset', forcedRules: ['goalEscape'] });
    step(s, { ...NO_INPUT, abilityPressed: 1 });
    expect(s.player.abilityUses).toBe(1);
    run(s, 5.1);
    s.rules.active.push({ id: 'mirror', startedAt: s.elapsed, endsAt: s.elapsed + 3, params: {} });
    step(s, { ...NO_INPUT, abilityPressed: 1 });
    expect(s.rules.active.map((r) => r.id)).toEqual(['mirror']);
    expect(s.player.abilityUses).toBe(0);
    expect(s.mods.goalEscape).toBe(false);
    expect(s.mods.invertX).toBe(true); // 他のルールは残る
  });

  test('ルール拒否権：予告中なら止める／なければ次のルール変更を無効化', () => {
    const s = createGame(1, { ability: 'veto', forcedRules: ['gravity'] });
    run(s, 3.5);
    expect(s.rules.pending?.id).toBe('gravity');
    step(s, { ...NO_INPUT, abilityPressed: 1 });
    expect(s.rules.pending).toBeNull();
    run(s, 3);
    expect(s.rules.active).toHaveLength(0);
    expect(s.fx.gravity).toBe(1);

    const t = createGame(2, { ability: 'veto' });
    step(t, { ...NO_INPUT, abilityPressed: 1 });
    expect(t.player.vetoArmed).toBe(true);
    let vetoed: RuleId | null = null;
    until(t, () => vetoed !== null, (g) => {
      g.player.shieldLeft = 999;
      for (const ev of g.events) if (ev.type === 'ruleVetoed') vetoed = ev.id;
      return wiggle(g);
    });
    expect(t.rules.pending).toBeNull();
    expect(t.player.vetoArmed).toBe(false);
    // 次のルールはふつうに来る
    until(t, () => t.rules.pending !== null, (g) => {
      g.player.shieldLeft = 999;
      return wiggle(g);
    });
    expect(t.rules.pending!.id).not.toBe(vetoed);
  });

  test('時間停止：敵と障害物が 2 秒止まる（自機は動ける）', () => {
    const s = reactiveGame(1, { ability: 'timeStop' });
    run(s, 4);
    spawnEnemy(s, 'zako', 1);
    const e = s.enemies.find((x) => x.active)!;
    const y0 = e.y;
    const d0 = s.distance;
    const x0 = s.player.x;
    step(s, { ...NO_INPUT, abilityPressed: 1 });
    run(s, ABILITY_VALUES.timeStopSec - 0.1, { ...NO_INPUT, moveAxis: 1 });
    expect(e.y).toBe(y0);
    expect(s.player.x).toBeGreaterThan(x0);
    run(s, 0.3);
    expect(e.y).toBeGreaterThan(y0);
    expect(s.distance - d0).toBeLessThan(40);
  });
});
