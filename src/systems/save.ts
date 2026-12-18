/**
 * 保存処理を一元管理する（SaveManager。§15）。
 * - 端末内（AsyncStorage。ブラウザでは localStorage）に JSON で 1 件だけ保存する。
 * - version を持たせ、項目が増えても古いデータを読み込めるようにする（将来のデータ移行）。
 * - 保存するのはゲーム終了時だけ（プレイ中に重い保存をしない。MASTER_PROMPT 6-5）。
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CharacterId } from '../data/entities';
import type { SkinId } from '../data/skins';
import type { ReplayLog } from '../game/replay';

const KEY = 'rule-houkai/save';
/** 1：Phase 1〜3／2：Phase 4（発動回数・合計・スキン）／3：Phase 5（端末内ランキング・デイリー）／4：オンラインランキング */
export const SAVE_VERSION = 4;

/** オンラインランキングに送れなかった記録（次に送り直す） */
export type PendingSubmit = {
  mode: 'normal' | 'daily';
  dailyKey?: string;
  score: number;
  clearSec: number | null;
  rulesSurvived: number;
  replay?: ReplayLog;
};
export type OnlineState = {
  /** 参加するか（null = まだ聞いていない） */
  joined: boolean | null;
  /** 端末ごとのランダムな ID（参加したときに作る） */
  playerId: string | null;
  pending: PendingSubmit[];
};

/** 端末内ランキングの 1 件 */
export type RankEntry = { value: number; at: string; character: CharacterId; daily: boolean };
export type Leaderboards = { score: RankEntry[]; time: RankEntry[]; rules: RankEntry[] };
/** デイリーチャレンジの 1 日分 */
export type DailyRecord = {
  best: number;
  attempts: number;
  cleared: boolean;
  bestClearSec: number | null;
  /** ベストのときの入力の記録（オンラインランキングで再生して確かめる用） */
  bestReplay: ReplayLog | null;
};

/** ランキングに残す件数・デイリーを残す日数 */
export const BOARD_SIZE = 10;
export const DAILY_KEEP_DAYS = 30;

export type SaveData = {
  version: number;
  highScore: number;
  /** 最速クリアタイム（秒）。未クリアなら null */
  bestClearSec: number | null;
  clears: number;
  gameOvers: number;
  /** Phase 2 以降で使う */
  discoveredRules: string[];
  discoveredCombos: string[];
  /** ルールごとの発動回数（図鑑） */
  ruleCounts: Record<string, number>;
  /** 組み合わせごとの、出会ったプレイ数（図鑑） */
  comboCounts: Record<string, number>;
  /** 合計の記録（実績用） */
  totals: { plays: number; befriended: number; shotKills: number };
  achievements: string[];
  unlockedCharacters: CharacterId[];
  selectedCharacter: CharacterId;
  unlockedSkins: SkinId[];
  selectedSkin: SkinId;
  selectedAbility: string | null;
  leaderboards: Leaderboards;
  /** 日付（日本時間 YYYY-MM-DD）ごと */
  daily: Record<string, DailyRecord>;
  settings: { sound: boolean; bgm: boolean; vibration: boolean };
  /** 遊び方を見たか（初回だけ自動で出す） */
  tutorialSeen: boolean;
  online: OnlineState;
};

export const DEFAULT_SAVE: SaveData = {
  version: SAVE_VERSION,
  highScore: 0,
  bestClearSec: null,
  clears: 0,
  gameOvers: 0,
  discoveredRules: [],
  discoveredCombos: [],
  ruleCounts: {},
  comboCounts: {},
  totals: { plays: 0, befriended: 0, shotKills: 0 },
  achievements: [],
  unlockedCharacters: ['salaryman'],
  selectedCharacter: 'salaryman',
  unlockedSkins: ['standard'],
  selectedSkin: 'standard',
  selectedAbility: null,
  leaderboards: { score: [], time: [], rules: [] },
  daily: {},
  settings: { sound: true, bgm: true, vibration: true },
  tutorialSeen: false,
  online: { joined: null, playerId: null, pending: [] },
};

/** 壊れた値や古い版のデータでも、足りない項目を既定値で埋めて返す */
export function migrate(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SAVE };
  const r = raw as Partial<SaveData>;
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const arr = <T,>(v: unknown, d: T[]) => (Array.isArray(v) ? (v as T[]) : d);
  const rec = (v: unknown): Record<string, number> =>
    v && typeof v === 'object' && !Array.isArray(v) ? { ...(v as Record<string, number>) } : {};
  const totals = (r.totals ?? {}) as Partial<SaveData['totals']>;
  return {
    version: SAVE_VERSION,
    highScore: num(r.highScore, 0),
    bestClearSec: typeof r.bestClearSec === 'number' ? r.bestClearSec : null,
    clears: num(r.clears, 0),
    gameOvers: num(r.gameOvers, 0),
    discoveredRules: arr(r.discoveredRules, []),
    discoveredCombos: arr(r.discoveredCombos, []),
    ruleCounts: rec(r.ruleCounts),
    comboCounts: rec(r.comboCounts),
    totals: {
      // 版 1 には合計プレイ数が無いので、クリア＋ゲームオーバーの回数から作る
      plays: num(totals.plays, num(r.clears, 0) + num(r.gameOvers, 0)),
      befriended: num(totals.befriended, 0),
      shotKills: num(totals.shotKills, 0),
    },
    achievements: arr(r.achievements, []),
    unlockedCharacters: arr(r.unlockedCharacters, DEFAULT_SAVE.unlockedCharacters),
    selectedCharacter: r.selectedCharacter ?? DEFAULT_SAVE.selectedCharacter,
    unlockedSkins: arr(r.unlockedSkins, DEFAULT_SAVE.unlockedSkins),
    selectedSkin: r.selectedSkin ?? DEFAULT_SAVE.selectedSkin,
    selectedAbility: r.selectedAbility ?? null,
    // 版 2 以前にはランキングが無いので、ハイスコアと最速クリアを 1 件目として入れる
    leaderboards: r.leaderboards
      ? {
          score: arr(r.leaderboards.score, []),
          time: arr(r.leaderboards.time, []),
          rules: arr(r.leaderboards.rules, []),
        }
      : {
          score: num(r.highScore, 0) > 0 ? [{ value: num(r.highScore, 0), at: '', character: 'salaryman', daily: false }] : [],
          time:
            typeof r.bestClearSec === 'number'
              ? [{ value: r.bestClearSec, at: '', character: 'salaryman', daily: false }]
              : [],
          rules: [],
        },
    daily: r.daily && typeof r.daily === 'object' ? { ...r.daily } : {},
    settings: { ...DEFAULT_SAVE.settings, ...(r.settings ?? {}) },
    // 以前から遊んでいる人には遊び方を自動で出さない
    tutorialSeen: r.tutorialSeen ?? num(r.clears, 0) + num(r.gameOvers, 0) > 0,
    online: {
      joined: typeof r.online?.joined === 'boolean' ? r.online.joined : null,
      playerId: typeof r.online?.playerId === 'string' ? r.online.playerId : null,
      pending: arr(r.online?.pending, []).slice(-5),
    },
  };
}

export async function loadSave(): Promise<SaveData> {
  try {
    const text = await AsyncStorage.getItem(KEY);
    return migrate(text ? JSON.parse(text) : null);
  } catch {
    return { ...DEFAULT_SAVE };
  }
}

export async function writeSave(save: SaveData): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // 保存に失敗してもゲームは続けられるようにする（次回の保存で再挑戦）
  }
}
