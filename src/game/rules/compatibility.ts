/**
 * ルールの組み合わせ可否（RuleCompatibility。SPEC_NOTES N-08）。
 * 互換性のないルールは同時に発動させない（§6-3・§10-6）。
 */
import type { RuleId } from '../../data/rules';

const INCOMPATIBLE: [RuleId, RuleId, string][] = [
  ['gravity', 'floor', '上下が変わる最中に床が抜けると逃げ場がない'],
  ['gravity', 'rotate', '向きの変化が重なり、操作が分からなくなる'],
  ['mirror', 'rotate', '左右の感覚が二重に狂う'],
  ['noAttack', 'traitor', '味方化の意味がなくなる（撃てないので見分ける必要がない）'],
  ['noAttack', 'swarm', '大量の敵を撃てないと、避けるしかなくなる'],
];

export function isCompatible(a: RuleId, b: RuleId): boolean {
  if (a === b) return false;
  return !INCOMPATIBLE.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

export function compatibleWithAll(id: RuleId, others: RuleId[]): boolean {
  return others.every((o) => isCompatible(id, o));
}

export const INCOMPATIBLE_PAIRS = INCOMPATIBLE;
