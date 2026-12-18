/**
 * 行動反応の定義（§7-1）。数値は初期値で、実機テストで調整する。
 * BehaviorMonitor がこの条件を満たしたことを見つけ、RuleManager に「候補」として知らせる。
 */
import type { RuleId } from './rules';

export type BehaviorId = 'mash' | 'camping' | 'pacifist' | 'oneWay' | 'abilitySpam' | 'killStreak';

export type BehaviorDef = {
  id: BehaviorId;
  /** 行動の名前（図鑑・リザルト用） */
  name: string;
  /** 予告で出すツッコミ */
  callout: string;
  /** 反応して出すルール */
  rule: RuleId;
};

export const BEHAVIORS: Record<BehaviorId, BehaviorDef> = {
  mash: { id: 'mash', name: '攻撃連打', callout: '攻撃しすぎ！', rule: 'noAttack' },
  camping: { id: 'camping', name: '同じ場所に滞在', callout: 'そこに居座るな！', rule: 'floor' },
  pacifist: { id: 'pacifist', name: '敵を倒さず回避', callout: '避けてばかりだな？', rule: 'swarm' },
  oneWay: { id: 'oneWay', name: '同じ方向へ移動', callout: 'そっちばかり行くな！', rule: 'mirror' },
  abilitySpam: { id: 'abilitySpam', name: '特殊能力連発', callout: '能力に頼りすぎ！', rule: 'turbo' },
  killStreak: { id: 'killStreak', name: '敵を連続撃破', callout: '倒しすぎだ！', rule: 'giant' },
};

/** §7-1 の条件（初期値） */
export const BEHAVIOR_LIMITS = {
  mash: { count: 8, windowSec: 5 },
  camping: { sec: 6, radius: 24 },
  pacifist: { sec: 10, minPassed: 3 },
  oneWay: { sec: 4 },
  abilitySpam: { count: 2, windowSec: 10 },
  killStreak: { count: 5, windowSec: 8 },
} as const;

/** §7-2 行動反応の制限 */
export const REACTION_LIMITS = {
  maxPerPlay: 3,
  minIntervalSec: 12,
  /** 条件を満たしてから、発動できないまま何秒たったら見送るか（古い行動に反応しない） */
  candidateTtlSec: 6,
  /** 15 秒までは通常プレイ（§4-2）。行動反応もこれ以降 */
  startAfterSec: 15,
} as const;
