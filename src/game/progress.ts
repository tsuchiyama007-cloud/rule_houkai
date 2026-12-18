/**
 * 1 プレイの結果を保存データに反映する（純粋関数）。
 * ハイスコア・クリア回数・図鑑（ルール・組み合わせ・発動回数）・合計・実績・解放を、ここで一度に計算する。
 * 実際の保存（書き込み）は SaveManager（src/systems/save.ts）が行う。
 */
import { ACHIEVEMENTS, ACHIEVEMENT_IDS, type AchievementId } from '../data/achievements';
import type { CharacterId } from '../data/entities';
import { RULE_IDS } from '../data/rules';
import type { SkinId } from '../data/skins';
import {
  BOARD_SIZE,
  DAILY_KEEP_DAYS,
  type DailyRecord,
  type RankEntry,
  type SaveData,
} from '../systems/save';
import { daysBefore } from './daily';
import type { ReplayLog } from './replay';
import type { GameStats } from './types';

export type PlayRecord = {
  cleared: boolean;
  score: number;
  clearSec: number | null;
  /** このプレイで出会ったルール・組み合わせ */
  rules?: string[];
  combos?: string[];
  /** 実績の判定に使う（無ければ実績は判定しない） */
  stats?: GameStats;
  hpLeft?: number;
  /** 端末内ランキング用 */
  at?: string;
  character?: CharacterId;
  /** デイリーチャレンジなら、その日付（日本時間 YYYY-MM-DD）と入力の記録 */
  dailyKey?: string;
  replay?: ReplayLog;
};

/** 端末内ランキングでの順位（10 位以内に入らなければ null） */
export type Ranks = { score: number | null; time: number | null; rules: number | null };
export type DailyNews = { key: string; best: number; attempts: number; newBest: boolean };

export type PlayOutcome = {
  save: SaveData;
  newHighScore: boolean;
  newBestTime: boolean;
  newRules: string[];
  newCombos: string[];
  newAchievements: AchievementId[];
  newCharacters: CharacterId[];
  newSkins: SkinId[];
  ranks: Ranks;
  daily: DailyNews | null;
};

/** ランキングに 1 件入れる。order: 'desc' は大きいほど上、'asc' は小さいほど上。同点は先に取った方が上 */
export function insertRank(list: RankEntry[], entry: RankEntry, order: 'desc' | 'asc'): { list: RankEntry[]; rank: number | null } {
  const better = (a: number, b: number) => (order === 'desc' ? a > b : a < b);
  let i = 0;
  while (i < list.length && !better(entry.value, list[i].value)) i++;
  const next = [...list.slice(0, i), entry, ...list.slice(i)].slice(0, BOARD_SIZE);
  return { list: next, rank: i < BOARD_SIZE ? i + 1 : null };
}

/** リザルトに出す「今回の新記録・新発見」 */
export type ResultNews = Omit<PlayOutcome, 'save'>;

/** 実績の条件（save は今回のプレイを反映した後のもの） */
function achieved(id: AchievementId, rec: PlayRecord, save: SaveData): boolean {
  const st = rec.stats;
  const shotKills = st ? st.kills - st.befriended : 0;
  switch (id) {
    case 'firstClear':
      return save.clears >= 1;
    case 'mirror10':
      return !!st && st.mirrorSec >= 10;
    case 'pacifistClear':
      return rec.cleared && !!st && shotKills === 0;
    case 'goalChaser':
      return (save.ruleCounts.goalEscape ?? 0) >= 3;
    case 'hp1Clear':
      return rec.cleared && rec.hpLeft === 1;
    case 'tripleClear':
      return rec.cleared && !!st && st.rulesAtEnd >= 3;
    case 'noAbilityClear':
      return rec.cleared && !!st && st.abilityUses === 0;
    case 'noDamageClear':
      return rec.cleared && !!st && st.damageTaken === 0;
    case 'seenThrough':
      return !!st && st.reactions.length >= 3;
    case 'friends10':
      return save.totals.befriended >= 10;
    case 'allRules':
      return RULE_IDS.every((r) => save.discoveredRules.includes(r));
    case 'combo10':
      return save.discoveredCombos.length >= 10;
    case 'score5000':
      return rec.score >= 5000;
  }
}

export function applyPlay(save: SaveData, rec: PlayRecord): PlayOutcome {
  const st = rec.stats;
  const newHighScore = rec.score > save.highScore;
  const newBestTime =
    rec.cleared && rec.clearSec !== null && (save.bestClearSec === null || rec.clearSec < save.bestClearSec);
  const newRules = (rec.rules ?? []).filter((r) => !save.discoveredRules.includes(r));
  const newCombos = (rec.combos ?? []).filter((c) => !save.discoveredCombos.includes(c));

  const ruleCounts = { ...save.ruleCounts };
  for (const [id, n] of Object.entries(st?.ruleStarts ?? {})) ruleCounts[id] = (ruleCounts[id] ?? 0) + (n ?? 0);
  const comboCounts = { ...save.comboCounts };
  for (const c of rec.combos ?? []) comboCounts[c] = (comboCounts[c] ?? 0) + 1;

  let next: SaveData = {
    ...save,
    highScore: Math.max(save.highScore, rec.score),
    bestClearSec: newBestTime ? rec.clearSec : save.bestClearSec,
    clears: save.clears + (rec.cleared ? 1 : 0),
    gameOvers: save.gameOvers + (rec.cleared ? 0 : 1),
    discoveredRules: [...save.discoveredRules, ...newRules],
    discoveredCombos: [...save.discoveredCombos, ...newCombos],
    ruleCounts,
    comboCounts,
    totals: {
      plays: save.totals.plays + 1,
      befriended: save.totals.befriended + (st?.befriended ?? 0),
      shotKills: save.totals.shotKills + (st ? st.kills - st.befriended : 0),
    },
  };

  // 端末内ランキング（§11-4：最高スコア・最速クリア・特殊ルール突破数）
  const base = { at: rec.at ?? '', character: rec.character ?? 'salaryman', daily: !!rec.dailyKey };
  const ranks: Ranks = { score: null, time: null, rules: null };
  const boards = { ...next.leaderboards };
  if (rec.score > 0) {
    const r = insertRank(boards.score, { ...base, value: rec.score }, 'desc');
    boards.score = r.list;
    ranks.score = r.rank;
  }
  if (rec.cleared && rec.clearSec !== null) {
    const r = insertRank(boards.time, { ...base, value: rec.clearSec }, 'asc');
    boards.time = r.list;
    ranks.time = r.rank;
  }
  if (st && st.rulesSurvived > 0) {
    const r = insertRank(boards.rules, { ...base, value: st.rulesSurvived }, 'desc');
    boards.rules = r.list;
    ranks.rules = r.rank;
  }
  next = { ...next, leaderboards: boards };

  // デイリーチャレンジ：その日のベストと挑戦回数（古い日は 30 日で消す）
  let daily: DailyNews | null = null;
  if (rec.dailyKey) {
    const key = rec.dailyKey;
    const prev: DailyRecord = next.daily[key] ?? { best: 0, attempts: 0, cleared: false, bestClearSec: null, bestReplay: null };
    const newBest = prev.attempts === 0 || rec.score > prev.best;
    const day: DailyRecord = {
      best: newBest ? rec.score : prev.best,
      attempts: prev.attempts + 1,
      cleared: prev.cleared || rec.cleared,
      bestClearSec:
        rec.cleared && rec.clearSec !== null && (prev.bestClearSec === null || rec.clearSec < prev.bestClearSec)
          ? rec.clearSec
          : prev.bestClearSec,
      bestReplay: newBest ? (rec.replay ?? null) : prev.bestReplay,
    };
    const oldest = daysBefore(key, DAILY_KEEP_DAYS - 1);
    const kept = Object.fromEntries(Object.entries(next.daily).filter(([k]) => k >= oldest));
    next = { ...next, daily: { ...kept, [key]: day } };
    daily = { key, best: day.best, attempts: day.attempts, newBest };
  }

  const newAchievements = ACHIEVEMENT_IDS.filter((id) => !next.achievements.includes(id) && achieved(id, rec, next));
  const newCharacters: CharacterId[] = [];
  const newSkins: SkinId[] = [];
  for (const id of newAchievements) {
    const r = ACHIEVEMENTS[id].reward;
    if (r?.character && !next.unlockedCharacters.includes(r.character)) newCharacters.push(r.character);
    if (r?.skin && !next.unlockedSkins.includes(r.skin)) newSkins.push(r.skin);
  }
  next = {
    ...next,
    achievements: [...next.achievements, ...newAchievements],
    unlockedCharacters: [...next.unlockedCharacters, ...newCharacters],
    unlockedSkins: [...next.unlockedSkins, ...newSkins],
  };
  return {
    save: next,
    newHighScore,
    newBestTime,
    newRules,
    newCombos,
    newAchievements,
    newCharacters,
    newSkins,
    ranks,
    daily,
  };
}
