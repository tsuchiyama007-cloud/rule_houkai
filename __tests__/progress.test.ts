import { ACHIEVEMENTS, ACHIEVEMENT_IDS } from '../src/data/achievements';
import { NAMED_COMBOS } from '../src/data/combos';
import { CHARACTERS, CHARACTER_IDS } from '../src/data/entities';
import { RULES, RULE_IDS, comboId } from '../src/data/rules';
import { SKINS, SKIN_IDS } from '../src/data/skins';
import { STEP } from '../src/game/config';
import { createGame, step } from '../src/game/engine';
import { applyPlay, type PlayRecord } from '../src/game/progress';
import { isCompatible } from '../src/game/rules/compatibility';
import { computeScore } from '../src/game/score';
import { NO_INPUT, type GameStats } from '../src/game/types';
import { DEFAULT_SAVE, SAVE_VERSION, migrate, type SaveData } from '../src/systems/save';

const stats = (o: Partial<GameStats> = {}): GameStats => ({
  kills: 0,
  attacks: 0,
  damageTaken: 0,
  rulesSurvived: 0,
  enemiesPassed: 0,
  befriended: 0,
  maxSimultaneousRules: 0,
  reactions: [],
  abilityUses: 0,
  mirrorSec: 0,
  rulesAtEnd: 0,
  ruleStarts: {},
  ...o,
});
const play = (o: Partial<PlayRecord> = {}, st: Partial<GameStats> = {}): PlayRecord => ({
  cleared: false,
  score: 0,
  clearSec: null,
  rules: [],
  combos: [],
  stats: stats(st),
  hpLeft: 0,
  ...o,
});
const fresh = (): SaveData => migrate(null);

describe('保存データ v2（§15）', () => {
  test('版 1 のデータを読み込める（合計プレイ数はクリア＋ゲームオーバー）', () => {
    const v1 = { version: 1, highScore: 2950, bestClearSec: 120.3, clears: 2, gameOvers: 5, discoveredRules: ['mirror'], selectedAbility: 'veto' };
    const m = migrate(v1);
    expect(m.version).toBe(SAVE_VERSION);
    expect(m).toMatchObject({ highScore: 2950, clears: 2, selectedAbility: 'veto', discoveredRules: ['mirror'] });
    expect(m.totals.plays).toBe(7);
    expect(m.unlockedSkins).toEqual(['standard']);
    expect(m.selectedCharacter).toBe('salaryman');
    expect(m.ruleCounts).toEqual({});
  });

  test('JSON にして戻しても同じ', () => {
    const r = applyPlay(fresh(), play({ cleared: true, score: 3000, clearSec: 118, rules: ['mirror'], combos: [] }, { ruleStarts: { mirror: 2 } }));
    expect(migrate(JSON.parse(JSON.stringify(r.save)))).toEqual(r.save);
  });
});

describe('1 プレイの反映（図鑑の記録）', () => {
  test('発動回数・組み合わせの回数・合計を足していく', () => {
    let s = applyPlay(fresh(), play({ rules: ['mirror', 'turbo'], combos: ['mirror+turbo'] }, { ruleStarts: { mirror: 2, turbo: 1 }, befriended: 2, kills: 5 })).save;
    s = applyPlay(s, play({ rules: ['mirror'], combos: ['mirror+turbo'] }, { ruleStarts: { mirror: 1 } })).save;
    expect(s.ruleCounts).toEqual({ mirror: 3, turbo: 1 });
    expect(s.comboCounts).toEqual({ 'mirror+turbo': 2 });
    expect(s.totals).toEqual({ plays: 2, befriended: 2, shotKills: 3 });
  });
});

describe('実績（§11-3）と解放', () => {
  test('初めてクリアすると「初めての定時」→ 巨大な赤ちゃんが解放', () => {
    const r = applyPlay(fresh(), play({ cleared: true, score: 2000, clearSec: 120, hpLeft: 2 }, { kills: 3, abilityUses: 1, damageTaken: 1 }));
    expect(r.newAchievements).toEqual(['firstClear']);
    expect(r.newCharacters).toEqual(['baby']);
    expect(r.save.unlockedCharacters).toEqual(['salaryman', 'baby']);
    // 2 回目は増えない
    const r2 = applyPlay(r.save, play({ cleared: true, score: 2000, clearSec: 120, hpLeft: 2 }, { kills: 3, abilityUses: 1, damageTaken: 1 }));
    expect(r2.newAchievements).toEqual([]);
  });

  test('§11-3 の例：HP1 クリア・敵を倒さずクリア・能力なしクリア・3 種同時発動中にクリア・左右反転 10 秒', () => {
    const r = applyPlay(
      fresh(),
      play({ cleared: true, score: 2500, clearSec: 121, hpLeft: 1 }, { kills: 4, befriended: 4, abilityUses: 0, damageTaken: 2, rulesAtEnd: 3, mirrorSec: 10.5 }),
    );
    expect(r.newAchievements).toEqual(
      expect.arrayContaining(['firstClear', 'pacifistClear', 'hp1Clear', 'tripleClear', 'noAbilityClear', 'mirror10']),
    );
    expect(r.newAchievements).not.toContain('noDamageClear');
    expect(r.newCharacters).toEqual(expect.arrayContaining(['baby', 'chicken']));
  });

  test('ゲームオーバーではクリア系の実績は取れない', () => {
    const r = applyPlay(fresh(), play({ cleared: false, score: 900, hpLeft: 0 }, { kills: 0, rulesAtEnd: 3 }));
    expect(r.newAchievements).toEqual([]);
  });

  test('合計で取る実績：ゴールに 3 回逃げられる・握手 10 人', () => {
    let s = fresh();
    for (let i = 0; i < 2; i++) s = applyPlay(s, play({}, { ruleStarts: { goalEscape: 1 }, befriended: 4, kills: 4 })).save;
    expect(s.achievements).not.toContain('goalChaser');
    const r = applyPlay(s, play({}, { ruleStarts: { goalEscape: 1 }, befriended: 2, kills: 2 }));
    expect(r.newAchievements).toEqual(expect.arrayContaining(['goalChaser', 'friends10']));
  });

  test('全ルール発見でトイレ、組み合わせ 10 種でネオン、ノーダメージでゴールド', () => {
    const allPairs: string[] = [];
    for (const a of RULE_IDS) for (const b of RULE_IDS) if (a < b && isCompatible(a, b)) allPairs.push(comboId([a, b]));
    const r = applyPlay(
      fresh(),
      play({ cleared: true, score: 5200, clearSec: 119, hpLeft: 3, rules: [...RULE_IDS], combos: allPairs.slice(0, 10) }, { damageTaken: 0, kills: 20 }),
    );
    expect(r.newAchievements).toEqual(expect.arrayContaining(['allRules', 'combo10', 'noDamageClear', 'score5000']));
    expect(r.newCharacters).toEqual(expect.arrayContaining(['toilet']));
    expect(r.newSkins).toEqual(expect.arrayContaining(['gold', 'neon']));
    expect(r.save.unlockedSkins).toEqual(expect.arrayContaining(['standard', 'gold', 'neon']));
  });

  test('解放されるキャラ・スキンには、すべて取り方がある（取り方の無いご褒美が無い）', () => {
    for (const id of CHARACTER_IDS) {
      const by = CHARACTERS[id].unlockBy;
      if (by) expect(ACHIEVEMENTS[by as keyof typeof ACHIEVEMENTS].reward?.character).toBe(id);
    }
    for (const sk of SKIN_IDS) {
      if (sk === 'standard') continue;
      expect(ACHIEVEMENT_IDS.some((a) => ACHIEVEMENTS[a].reward?.skin === sk)).toBe(true);
      expect(SKINS[sk].main).toBeTruthy();
    }
  });
});

describe('図鑑のデータ', () => {
  test('名前付きの組み合わせは、実際に同時発動できる組み合わせだけ', () => {
    for (const c of Object.values(NAMED_COMBOS)) {
      expect(c.ids).toHaveLength(2);
      expect(isCompatible(c.ids[0], c.ids[1])).toBe(true);
      for (const id of c.ids) expect(RULES[id]).toBeTruthy();
    }
  });

  test('実際のプレイから、ルールごとの発動回数と終了時の発動数が記録される', () => {
    const s = createGame(11);
    while (s.status === 'playing') {
      s.player.shieldLeft = 999;
      step(s, NO_INPUT);
    }
    const total = Object.values(s.stats.ruleStarts).reduce((a, b) => a + (b ?? 0), 0);
    expect(total).toBe(s.rules.history.length - 0 /* 拒否権なし */);
    expect(s.stats.rulesAtEnd).toBeGreaterThanOrEqual(0);
    expect(computeScore(s).total).toBeGreaterThan(0);
    expect(STEP).toBeGreaterThan(0);
  });
});
