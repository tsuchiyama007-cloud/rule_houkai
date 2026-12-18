/** 特殊能力（§3-3）。ゲーム開始時に 1 つ選ぶ。どれも 1 プレイ 1 回 */
export type AbilityId = 'reset' | 'badge' | 'veto' | 'timeStop';

export type AbilityDef = {
  id: AbilityId;
  name: string;
  description: string;
  icon: string;
  uses: number;
};

export const ABILITIES: Record<AbilityId, AbilityDef> = {
  reset: { id: 'reset', name: 'リセットボタン', description: '発動中のルールを 1 つ解除（残り時間が一番長いもの）', icon: '🔄', uses: 1 },
  badge: { id: 'badge', name: '無敵社員証', description: '3 秒間ダメージを受けない', icon: '🪪', uses: 1 },
  veto: { id: 'veto', name: 'ルール拒否権', description: '次のルール変更を 1 回無効化（予告中なら、そのルールを止める）', icon: '✋', uses: 1 },
  timeStop: { id: 'timeStop', name: '時間停止', description: '敵と障害物を 2 秒間止める', icon: '⏸', uses: 1 },
};

export const ABILITY_IDS = Object.keys(ABILITIES) as AbilityId[];
export const DEFAULT_ABILITY: AbilityId = 'reset';

export const ABILITY_VALUES = {
  badgeSec: 3,
  timeStopSec: 2,
} as const;
