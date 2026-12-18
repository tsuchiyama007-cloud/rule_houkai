import { SCORE } from './config';
import type { GameState } from './types';

export type ScoreBreakdown = {
  survival: number;
  kills: number;
  rules: number;
  clear: number;
  hp: number;
  total: number;
};

/** §14 最終スコア = 生存時間 + 敵撃破 + ルール突破 + クリアボーナス + HP 残存ボーナス */
export function computeScore(state: GameState): ScoreBreakdown {
  const seconds = Math.floor(state.endedAt ?? state.elapsed);
  const cleared = state.status === 'cleared';
  const b = {
    survival: seconds * SCORE.perSecond,
    kills: state.stats.kills * SCORE.perKill,
    rules: state.stats.rulesSurvived * SCORE.perRuleSurvived,
    clear: cleared ? SCORE.clearBonus : 0,
    // HP 残存ボーナスはクリア時のみ（ゲームオーバー時は HP 0 なので同じ結果になる）
    hp: cleared ? state.player.hp * SCORE.perHpLeft : 0,
  };
  return { ...b, total: b.survival + b.kills + b.rules + b.clear + b.hp };
}
