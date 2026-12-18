/**
 * 実績（§11-3）。条件の判定は src/game/progress.ts。
 * reward：取ると解放されるキャラクター・スキン。
 */
import type { CharacterId } from './entities';
import type { SkinId } from './skins';

export type AchievementId =
  | 'firstClear'
  | 'mirror10'
  | 'pacifistClear'
  | 'goalChaser'
  | 'hp1Clear'
  | 'tripleClear'
  | 'noAbilityClear'
  | 'noDamageClear'
  | 'seenThrough'
  | 'friends10'
  | 'allRules'
  | 'combo10'
  | 'score5000';

export type AchievementDef = {
  id: AchievementId;
  name: string;
  description: string;
  icon: string;
  reward?: { character?: CharacterId; skin?: SkinId };
};

export const ACHIEVEMENTS: Record<AchievementId, AchievementDef> = {
  firstClear: { id: 'firstClear', name: '初めての定時', description: '1 回クリアする', icon: '🏁', reward: { character: 'baby' } },
  mirror10: { id: 'mirror10', name: '逆張り職人', description: '1 プレイで、左右反転中に合計 10 秒生き残る', icon: '⇄' },
  pacifistClear: { id: 'pacifistClear', name: '平和主義者', description: '敵を 1 体も撃たずにクリア（握手は OK）', icon: '🕊', reward: { character: 'chicken' } },
  goalChaser: { id: 'goalChaser', name: 'しつこい追跡者', description: 'ゴールに合計 3 回逃げられる', icon: '🏃' },
  hp1Clear: { id: 'hp1Clear', name: 'ギリギリ生還', description: 'HP 1 でクリア', icon: '💔' },
  tripleClear: { id: 'tripleClear', name: '三重苦', description: 'ルール 3 種類が同時発動中にクリア', icon: '🌀' },
  noAbilityClear: { id: 'noAbilityClear', name: '自力本願', description: '特殊能力を使わずにクリア', icon: '💪' },
  noDamageClear: { id: 'noDamageClear', name: '無傷の社員', description: 'ノーダメージでクリア', icon: '✨', reward: { skin: 'gold' } },
  seenThrough: { id: 'seenThrough', name: '見抜かれた男', description: '1 プレイで行動反応を 3 回出される', icon: '👀' },
  friends10: { id: 'friends10', name: '人望の人', description: '敵味方逆転で、合計 10 人と握手する', icon: '🤝' },
  allRules: { id: 'allRules', name: 'ルールマスター', description: '11 種類すべてのルールに出会う', icon: '📖', reward: { character: 'toilet' } },
  combo10: { id: 'combo10', name: '組み合わせ研究家', description: 'ルールの組み合わせを 10 種類発見する', icon: '🧪', reward: { skin: 'neon' } },
  score5000: { id: 'score5000', name: '高額査定', description: '1 プレイで 5,000 点以上', icon: '💰' },
};

export const ACHIEVEMENT_IDS = Object.keys(ACHIEVEMENTS) as AchievementId[];
