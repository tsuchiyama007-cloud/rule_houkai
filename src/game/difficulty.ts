/**
 * 難易度の補正（DifficultyManager。§8・MASTER_PROMPT STEP 5 / 6-4）。
 * 経過時間・HP・直近のダメージ・発動中のルール数から「補正の値」だけを計算する。
 * ゲーム内のオブジェクトは操作しない（spawner と RuleRandomizer がこの値を参照する）。
 *
 * 方針：上手くいっている人には少し難しく、苦戦している人には少し余裕を。
 * ただし救済しすぎて緊張感がなくならないよう、補正の幅は小さく抑える（§8-2）。
 */
import { HEALTH } from './config';
import type { GameState } from './types';

export type DifficultyMood = 'struggling' | 'normal' | 'cruising';

export type DifficultyTuning = {
  mood: DifficultyMood;
  /** 敵の出現間隔の倍率（1 より大きいと間隔が空く＝敵が少ない） */
  spawnIntervalMul: number;
  /** ★3 ルールの割合の倍率 */
  star3Mul: number;
};

/** 直近のダメージとみなす秒数 */
export const RECENT_DAMAGE_SEC = 10;
/** 好調とみなす、ノーダメージの秒数 */
export const CRUISING_SEC = 30;

export function recentDamageCount(s: GameState, withinSec = RECENT_DAMAGE_SEC): number {
  return s.damageTimes.filter((t) => s.elapsed - t <= withinSec).length;
}

export function tuneDifficulty(s: GameState): DifficultyTuning {
  const hp = s.player.hp;
  const recent = recentDamageCount(s);
  const lastDamage = s.damageTimes.length ? s.damageTimes[s.damageTimes.length - 1] : 0;
  const rules = s.rules.active.length;

  let mood: DifficultyMood = 'normal';
  let spawnIntervalMul = 1;
  let star3Mul = 1;

  if (hp <= 1 || recent >= 2) {
    // 苦戦中：連続でダメージを受けた・HP が残りわずか → 敵を一時的に減らし、★3 を出しにくく
    mood = 'struggling';
    spawnIntervalMul = 1.3;
    star3Mul = 0.5;
  } else if (hp === HEALTH.max && s.elapsed - lastDamage >= CRUISING_SEC && s.elapsed >= CRUISING_SEC) {
    // 好調：HP 満タンで 30 秒以上ノーダメージ → 難しい組み合わせを少し出やすく
    mood = 'cruising';
    spawnIntervalMul = 0.92;
    star3Mul = 1.25;
  } else if (hp < HEALTH.max) {
    // HP が減っている → ★3 を少し出しにくく（§8-2）
    star3Mul = 0.7;
  }

  // ルールが 2 つ以上重なっている間は、敵を少しだけ減らす（理不尽な見た目は歓迎、理不尽なバランスは禁止）
  if (rules >= 2) spawnIntervalMul *= 1 + 0.1 * (rules - 1);

  return { mood, spawnIntervalMul, star3Mul };
}
