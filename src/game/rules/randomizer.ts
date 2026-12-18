/**
 * ルールの抽選（RuleRandomizer）。抽選だけを担当し、ゲームの状態は変更しない（MASTER_PROMPT 6-2）。
 * §6-1 の処理順：難易度 → 発動中 → 直近 2 回 → HP → 抽出 → ウェイトで選択。
 */
import { RANDOM_RULE_IDS, RULES, type RuleId } from '../../data/rules';
import type { Rng } from '../rng';
import { compatibleWithAll } from './compatibility';

export type DrawContext = {
  elapsed: number;
  hp: number;
  /** 発動中＋予告中のルール */
  active: RuleId[];
  /** これまでに発動したルール（古い順） */
  history: RuleId[];
  /** ゴールまでの残り秒数 */
  remainingSec: number;
  /** ★3 の割合に掛ける倍率（DifficultyManager。HP が少ない・苦戦中は下げ、好調なら少し上げる） */
  star3Mul?: number;
};

/** §6-2 経過時間ごとの ★3 の割合（残りは ★1〜2） */
export function star3Ratio(elapsed: number): number {
  if (elapsed < 30) return 0.2;
  if (elapsed < 60) return 0.35;
  if (elapsed < 90) return 0.5;
  return 0.6;
}

/** 直近 2 回に出たルールのウェイト倍率（§6-3） */
export const RECENT_WEIGHT = 0.35;

/** 抽選できるルール（§6-3 の制限を適用） */
export function candidates(ctx: DrawContext): RuleId[] {
  const last = ctx.history[ctx.history.length - 1];
  return RANDOM_RULE_IDS.filter((id) => {
    const r = RULES[id];
    if (ctx.active.includes(id)) return false; // 発動中は再抽選しない
    if (id === last) return false; // 同じルールの連続発動は禁止
    if (!compatibleWithAll(id, ctx.active)) return false; // 互換性
    if (ctx.hp <= 1 && r.stars === 3) return false; // HP 1 では危険なルールを延期（§8-2・§10-4）
    if (r.minRemainingSec > 0 && ctx.remainingSec < r.minRemainingSec) return false;
    return true;
  });
}

export function ruleWeight(id: RuleId, ctx: DrawContext): number {
  const recent = ctx.history.slice(-2);
  return RULES[id].weight * (recent.includes(id) ? RECENT_WEIGHT : 1);
}

/** 1 つ選ぶ。候補がなければ null（抽選を延期する） */
export function drawRule(ctx: DrawContext, rng: Rng): RuleId | null {
  const pool = candidates(ctx);
  if (pool.length === 0) return null;
  const p3 = Math.min(0.85, star3Ratio(ctx.elapsed) * (ctx.star3Mul ?? 1));
  const hard = pool.filter((id) => RULES[id].stars === 3);
  const easy = pool.filter((id) => RULES[id].stars !== 3);
  let tier = rng.next() < p3 ? hard : easy;
  if (tier.length === 0) tier = tier === hard ? easy : hard;
  const total = tier.reduce((s, id) => s + ruleWeight(id, ctx), 0);
  let r = rng.next() * total;
  for (const id of tier) {
    r -= ruleWeight(id, ctx);
    if (r < 0) return id;
  }
  return tier[tier.length - 1];
}
