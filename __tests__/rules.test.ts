import { ENEMIES } from '../src/data/entities';
import { RANDOM_RULE_IDS, RULES, RULE_IDS, type RuleId } from '../src/data/rules';
import { ATTACK, HEALTH, PLAYER, STEP } from '../src/game/config';
import { createGame, overHole, step } from '../src/game/engine';
import { createRng } from '../src/game/rng';
import { isCompatible } from '../src/game/rules/compatibility';
import { FLOOR_CRUMBLE_SEC, GIANT_SCALE, ROTATE_DEG, TURBO_MUL } from '../src/game/rules/effects';
import { WARNING_SEC, computeModifiers, maxRulesAt } from '../src/game/rules/manager';
import { RECENT_WEIGHT, candidates, drawRule, type DrawContext } from '../src/game/rules/randomizer';
import { computeScore } from '../src/game/score';
import { LANE_W, laneCenter, lanesArrivingAround, spawnEnemy, spawnObstacle } from '../src/game/spawner';
import { NO_INPUT, type GameInput, type GameState } from '../src/game/types';

const run = (s: GameState, sec: number, input: GameInput = NO_INPUT) => {
  for (let i = 0; i < Math.round(sec / STEP); i++) step(s, input);
  return s;
};
const isActive = (s: GameState, id: RuleId) => s.rules.active.some((r) => r.id === id);
/** 試験モードで 1 つのルールを出し、発動した直後の状態を返す（予告 3 秒 → 発動 5 秒） */
const withRule = (id: RuleId, seed = 1) => {
  const s = createGame(seed, { forcedRules: [id] });
  while (!isActive(s, id)) {
    s.player.invincibleLeft = 999;
    step(s, NO_INPUT);
  }
  s.player.invincibleLeft = Math.max(0, s.player.invincibleLeft - 900);
  // このルールだけを見たいので、次の試験ルールは出さない
  s.rules.forced = null;
  s.rules.nextDrawAt = Infinity;
  return s;
};
const clearHazards = (s: GameState) => {
  s.enemies.forEach((e) => (e.active = false));
  s.obstacles.forEach((o) => (o.active = false));
};

describe('ルール定義', () => {
  test('10 種類＋敵大量発生に必要な項目があり、継続時間は §4-4 のとおり（最低 7 秒・N-02）', () => {
    expect(RANDOM_RULE_IDS).toHaveLength(10);
    expect(RULE_IDS).toHaveLength(11);
    expect(RANDOM_RULE_IDS).not.toContain('swarm');
    const expected: Record<RuleId, number> = {
      mirror: 8, turbo: 8, gravity: 7, traitor: 10, noAttack: 8, giant: 10, clone: 10, floor: 7, goalEscape: 12, rotate: 7, swarm: 8,
    };
    for (const id of RULE_IDS) {
      const r = RULES[id];
      expect(r.durationSec).toBe(expected[id]);
      expect(r.durationSec).toBeGreaterThanOrEqual(7);
      expect(r.name && r.description && r.warning && r.icon && r.hint).toBeTruthy();
      if (!r.reactionOnly) expect(r.weight).toBeGreaterThan(0);
    }
  });

  test('同時発動禁止の組み合わせ（N-08）', () => {
    expect(isCompatible('gravity', 'floor')).toBe(false);
    expect(isCompatible('rotate', 'gravity')).toBe(false);
    expect(isCompatible('mirror', 'rotate')).toBe(false);
    expect(isCompatible('traitor', 'noAttack')).toBe(false);
    expect(isCompatible('mirror', 'turbo')).toBe(true);
    expect(isCompatible('mirror', 'mirror')).toBe(false);
  });
});

describe('抽選（RuleRandomizer）', () => {
  const ctx = (o: Partial<DrawContext> = {}): DrawContext => ({
    elapsed: 50, hp: 3, active: [], history: [], remainingSec: 60, ...o,
  });

  test('発動中・直前に出た・互換性のないルールは候補から外す', () => {
    const c = candidates(ctx({ active: ['gravity'], history: ['turbo', 'gravity'] }));
    expect(c).not.toContain('gravity');
    expect(c).not.toContain('floor');
    expect(c).not.toContain('rotate');
    const c2 = candidates(ctx({ history: ['mirror'] }));
    expect(c2).not.toContain('mirror');
  });

  test('HP 1 のときは ★3 を出さない', () => {
    const c = candidates(ctx({ hp: 1 }));
    expect(c.every((id) => RULES[id].stars !== 3)).toBe(true);
    expect(c.length).toBeGreaterThan(0);
  });

  test('ゴール直前は重力反転・床消失を出さない', () => {
    const c = candidates(ctx({ remainingSec: 8 }));
    expect(c).not.toContain('gravity');
    expect(c).not.toContain('floor');
  });

  test('§6-2 の比率に近く、直近 2 回のルールは出にくい', () => {
    const rng = createRng(42);
    const count = (o: Partial<DrawContext>, n = 20000) => {
      const m = new Map<RuleId, number>();
      for (let i = 0; i < n; i++) {
        const id = drawRule(ctx(o), rng)!;
        m.set(id, (m.get(id) ?? 0) + 1);
      }
      return m;
    };
    const early = count({ elapsed: 20 });
    const hard = [...early].filter(([id]) => RULES[id].stars === 3).reduce((a, [, n]) => a + n, 0) / 20000;
    expect(hard).toBeGreaterThan(0.17);
    expect(hard).toBeLessThan(0.23);
    const late = count({ elapsed: 100 });
    const hard2 = [...late].filter(([id]) => RULES[id].stars === 3).reduce((a, [, n]) => a + n, 0) / 20000;
    expect(hard2).toBeGreaterThan(0.56);
    expect(hard2).toBeLessThan(0.64);
    // 直近 2 回（2 つ前）に出た mirror は、出ていない noAttack（同じウェイト）より出にくい
    const recent = count({ history: ['mirror', 'turbo'] });
    const ratio = (recent.get('mirror') ?? 0) / (recent.get('noAttack') ?? 1);
    expect(ratio).toBeGreaterThan(RECENT_WEIGHT * 0.8);
    expect(ratio).toBeLessThan(RECENT_WEIGHT * 1.25);
  });
});

describe('RuleManager（100 シード × 最後まで）', () => {
  test('§4-2 の時間割・予告 2 秒・継続時間・上限・連続禁止・互換性を守る', () => {
    const seen = new Set<RuleId>();
    let combos = 0;
    let maxActive = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const s = createGame(seed);
      const warnedAt = new Map<RuleId, number>();
      let last: RuleId | null = null;
      while (s.status === 'playing') {
        s.player.invincibleLeft = 999;
        step(s, NO_INPUT);
        for (const ev of s.events) {
          if (ev.type === 'ruleWarning') warnedAt.set(ev.id, s.elapsed);
          if (ev.type === 'ruleStart') {
            expect(s.elapsed).toBeGreaterThanOrEqual(15);
            expect(s.elapsed - warnedAt.get(ev.id)!).toBeCloseTo(WARNING_SEC, 5);
            expect(ev.id).not.toBe(last); // 連続禁止
            last = ev.id;
            seen.add(ev.id);
          }
          if (ev.type === 'ruleEnd' && s.status === 'playing') {
            const r = s.rules.history.lastIndexOf(ev.id);
            expect(r).toBeGreaterThanOrEqual(0);
          }
        }
        const ids = s.rules.active.map((r) => r.id);
        expect(new Set(ids).size).toBe(ids.length);
        // 行動反応はランダムの上限より 1 つ多くまで（N-25）
        expect(ids.length).toBeLessThanOrEqual(Math.min(3, maxRulesAt(s.elapsed) + 1));
        expect(ids.length).toBeLessThanOrEqual(3);
        for (const a of ids) for (const b of ids) if (a !== b) expect(isCompatible(a, b)).toBe(true);
        for (const r of s.rules.active) {
          expect(s.elapsed - r.startedAt).toBeLessThan(RULES[r.id].durationSec + STEP / 2);
        }
        maxActive = Math.max(maxActive, ids.length);
      }
      combos += s.rules.combos.length;
      expect(s.status).toBe('cleared');
      expect(s.rules.history.length).toBeGreaterThanOrEqual(5);
    }
    for (const id of RANDOM_RULE_IDS) expect(seen.has(id)).toBe(true); // 10 種類すべてが出る
    expect(combos).toBeGreaterThan(300); // 複数ルール区間で組み合わせが起きる（N-03。1 プレイ平均 6〜7 回）
    expect(maxActive).toBe(3); // 最終試練で 3 つ同時もある
  });

  test('HP 1 の間は ★3 が発動しない', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = createGame(seed);
      s.player.hp = 1;
      while (s.status === 'playing') {
        s.player.invincibleLeft = 999;
        step(s, NO_INPUT);
        for (const ev of s.events) if (ev.type === 'ruleWarning') expect(RULES[ev.id].stars).not.toBe(3);
      }
    }
  });

  test('ルールが終わるまで生き残るとルール突破 +1、スコア +100', () => {
    const s = withRule('clone');
    expect(s.stats.rulesSurvived).toBe(0);
    run(s, RULES.clone.durationSec + 0.1);
    expect(s.stats.rulesSurvived).toBe(1);
    expect(computeScore(s).rules).toBe(100);
  });

  test('ルールを 1 つ解除しても、他のルールの効果は消えない（補正値の合成）', () => {
    const s = createGame(1);
    s.rules.active = [
      { id: 'mirror', startedAt: 0, endsAt: 99, params: {} },
      { id: 'turbo', startedAt: 0, endsAt: 99, params: {} },
      { id: 'giant', startedAt: 0, endsAt: 99, params: {} },
    ];
    let m = computeModifiers(s);
    expect(m).toMatchObject({ invertX: true, speedMul: TURBO_MUL, enemyScale: GIANT_SCALE });
    s.rules.active = s.rules.active.filter((r) => r.id !== 'mirror');
    m = computeModifiers(s);
    expect(m).toMatchObject({ invertX: false, speedMul: TURBO_MUL, enemyScale: GIANT_SCALE });
    s.rules.active = [];
    expect(computeModifiers(s)).toMatchObject({ invertX: false, speedMul: 1, enemyScale: 1, attackEnabled: true });
  });

  test('発動直後、自機に 0.9 秒以内に届く敵はいない（§10-2）', () => {
    for (const id of RANDOM_RULE_IDS) {
      for (let seed = 1; seed <= 10; seed++) {
        const s = createGame(seed, { forcedRules: [id] });
        run(s, 4.95); // 予告中に敵を出しておく
        for (let l = 0; l < 5; l++) {
          spawnEnemy(s, 'zako', l);
          const e = s.enemies.filter((x) => x.active).pop()!;
          e.y = PLAYER.y - 60;
          e.friendly = false;
        }
        while (!isActive(s, id)) step(s, NO_INPUT);
        const near = s.enemies.filter((e) => e.active && !e.friendly && Math.abs(e.y - s.player.y) < 120);
        expect(near).toHaveLength(0);
      }
    }
  });

  test('同じシード・同じ入力なら、同じルール展開（§12）', () => {
    const play = () => {
      const s = createGame(777);
      while (s.status === 'playing') {
        s.player.invincibleLeft = 999;
        step(s, { ...NO_INPUT, moveAxis: Math.sin(s.tick / 40) });
      }
      return JSON.stringify([s.rules.history, s.rules.combos, s.endedAt, s.stats]);
    };
    expect(play()).toBe(play());
  });
});

describe('ルール 10 種類', () => {
  test('5-1 左右反転：右へドラッグ・右キーで左へ進む', () => {
    const s = withRule('mirror');
    clearHazards(s);
    const x0 = s.player.x;
    run(s, 0.3, { ...NO_INPUT, dragActive: true, dragDx: 0 });
    step(s, { ...NO_INPUT, dragActive: true, dragDx: 40 });
    run(s, 0.5, { ...NO_INPUT, dragActive: true, dragDx: 0 });
    expect(s.player.x).toBeCloseTo(x0 - 40);
    run(s, 0.2, { ...NO_INPUT, moveAxis: 1 });
    expect(s.player.x).toBeLessThan(x0 - 40);
  });

  test('5-2 超高速：床・敵が 1.5 倍速、自機も速くなる', () => {
    const s = withRule('turbo');
    clearHazards(s);
    const d0 = s.distance;
    spawnEnemy(s, 'zako', 0);
    const e = s.enemies.find((x) => x.active)!;
    const y0 = e.y;
    step(s, { ...NO_INPUT, moveAxis: 1 });
    expect(s.distance - d0).toBeCloseTo(100 * TURBO_MUL * STEP);
    expect(e.y - y0).toBeCloseTo((100 + ENEMIES.zako.extraSpeed) * TURBO_MUL * STEP);
    run(s, RULES.turbo.durationSec);
    expect(s.mods.speedMul).toBe(1);
  });

  test('5-3 重力反転：自機は上へ（移動中は無敵）、敵は下から、弾は下へ。終われば戻る', () => {
    const s = withRule('gravity');
    expect(s.player.invincibleLeft).toBeGreaterThan(1.5);
    expect(s.enemies.some((e) => e.active) || s.obstacles.some((o) => o.active)).toBe(false);
    run(s, 2.2);
    expect(s.player.y).toBe(PLAYER.yTop);
    run(s, 1.5);
    const spawned = s.enemies.filter((e) => e.active);
    expect(spawned.length).toBeGreaterThan(0);
    expect(spawned.every((e) => e.dir === -1 && e.y > PLAYER.yTop)).toBe(true);
    s.player.attackCooldown = 0;
    step(s, { ...NO_INPUT, attackPressed: 1 });
    expect(s.bullets.find((b) => b.active)!.dir).toBe(1);
    run(s, RULES.gravity.durationSec);
    expect(s.player.invincibleLeft).toBeGreaterThan(0);
    run(s, 2.5);
    expect(s.player.y).toBe(PLAYER.y);
  });

  test('5-4 敵味方逆転：緑の社員は当たっても平気（握手＝撃破扱い）、弾はすり抜ける。部長は敵のまま', () => {
    const s = withRule('traitor');
    clearHazards(s);
    spawnEnemy(s, 'zako', 2);
    const e = s.enemies.find((x) => x.active)!;
    e.friendly = true;
    s.player.x = laneCenter(2);
    e.y = 300;
    s.player.attackCooldown = 0;
    step(s, { ...NO_INPUT, attackPressed: 1 });
    run(s, 0.4);
    expect(e.active).toBe(true); // 弾はすり抜けた
    e.y = s.player.y;
    step(s, NO_INPUT);
    expect(e.active).toBe(false);
    expect(s.player.hp).toBe(HEALTH.max);
    expect(s.stats).toMatchObject({ kills: 1, befriended: 1 });
    // 発動中に出る敵：ザコの一部だけが味方、部長は味方にならない
    let friendly = 0;
    let zako = 0;
    for (let i = 0; i < 200; i++) {
      clearHazards(s);
      spawnEnemy(s, i % 2 ? 'zako' : 'bucho', 1);
      const x = s.enemies.find((q) => q.active)!;
      if (x.kind === 'bucho') expect(x.friendly).toBe(false);
      else {
        zako++;
        if (x.friendly) friendly++;
      }
    }
    expect(friendly / zako).toBeGreaterThan(0.35);
    expect(friendly / zako).toBeLessThan(0.65);
  });

  test('5-5 攻撃禁止：攻撃ボタンを押しても弾が出ない', () => {
    const s = withRule('noAttack');
    s.player.attackCooldown = 0;
    step(s, { ...NO_INPUT, attackPressed: 1, attackHeld: true });
    run(s, 1, { ...NO_INPUT, attackHeld: true });
    expect(s.stats.attacks).toBe(0);
    run(s, RULES.noAttack.durationSec);
    step(s, { ...NO_INPUT, attackPressed: 1 });
    expect(s.stats.attacks).toBe(1);
  });

  test('5-6 敵巨大化：見た目と当たり判定が 1.6 倍になり、終われば戻る', () => {
    const s = withRule('giant');
    run(s, 0.6);
    expect(s.fx.enemyScale).toBeCloseTo(GIANT_SCALE);
    clearHazards(s);
    // ふだんなら当たらない、少し横にずれた敵に当たる
    spawnEnemy(s, 'zako', 2);
    const e = s.enemies.find((x) => x.active)!;
    s.player.x = laneCenter(2) + (ENEMIES.zako.hitW + PLAYER.hitW) / 2 + 4;
    e.y = s.player.y;
    s.player.invincibleLeft = 0;
    step(s, NO_INPUT);
    expect(s.player.hp).toBe(HEALTH.max - 1);
    run(s, RULES.giant.durationSec + 0.6);
    expect(s.fx.enemyScale).toBe(1);
  });

  test('5-7 分身モード：分身の表示だけで、ダメージは増えない', () => {
    const s = withRule('clone');
    expect(s.mods.clones).toBe(true);
    clearHazards(s);
    run(s, 3);
    expect(s.player.hp).toBe(HEALTH.max);
    run(s, RULES.clone.durationSec);
    expect(s.mods.clones).toBe(false);
  });

  test('5-8 床消失：予告で列を決め、その列には敵を置かない。1 秒のヒビの後に穴、穴の上だとダメージ', () => {
    const s = createGame(5, { forcedRules: ['floor'] });
    while (!s.rules.pending) step(s, NO_INPUT);
    const lanes = s.rules.pending.params.lanes!;
    expect(lanes.length).toBeGreaterThanOrEqual(1);
    expect(lanes.length).toBeLessThanOrEqual(2);
    expect([...lanesArrivingAround(s, 3)]).toEqual(expect.arrayContaining(lanes));
    while (!isActive(s, 'floor')) step(s, NO_INPUT);
    s.player.x = laneCenter(lanes[0]);
    s.player.invincibleLeft = 0;
    run(s, FLOOR_CRUMBLE_SEC - 0.1);
    expect(s.player.hp).toBe(HEALTH.max); // ヒビの間はセーフ
    clearHazards(s);
    run(s, 0.2);
    expect(overHole(s)).toBe(true);
    expect(s.player.hp).toBe(HEALTH.max - 1);
    // 穴の列のふち（端 6px 以内）はセーフ
    s.player.x = lanes[0] * LANE_W + 3;
    expect(overHole(s)).toBe(false);
    run(s, RULES.floor.durationSec);
    expect(s.mods.holeLanes).toEqual([]);
  });

  test('5-9 ゴール逃亡：ゴールが遠ざかり（上限あり）、終われば戻ってくる。永久には逃げない', () => {
    const s = withRule('goalEscape');
    const before = s.rules.active[0];
    run(s, RULES.goalEscape.durationSec - 0.1);
    expect(s.fx.goalOffset).toBeGreaterThan(400);
    expect(s.fx.goalOffset).toBeLessThanOrEqual(650);
    expect(before.id).toBe('goalEscape');
    run(s, 6);
    expect(s.fx.goalOffset).toBe(0);
  });

  test('5-10 画面回転：小さな角度まで傾き、終われば戻る（操作はそのまま）', () => {
    const s = withRule('rotate');
    run(s, 1);
    expect(Math.abs(s.fx.rotationDeg)).toBe(ROTATE_DEG);
    expect(s.mods.invertX).toBe(false);
    run(s, RULES.rotate.durationSec);
    expect(s.fx.rotationDeg).toBe(0);
  });

  test('攻撃禁止以外では弾が出る（念のため：基本の攻撃）', () => {
    const s = withRule('clone');
    s.player.attackCooldown = 0;
    step(s, { ...NO_INPUT, attackPressed: 1 });
    expect(s.bullets.some((b) => b.active)).toBe(true);
    expect(ATTACK.damage).toBe(1);
    spawnObstacle(s, 0);
  });
});
