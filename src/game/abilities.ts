/**
 * 特殊能力（PlayerAbility。§3-3）。ゲーム開始時に 1 つ選び、1 プレイ 1 回使える。
 * 使えない状況（解除するルールがない など）では回数を減らさない。
 */
import { ABILITIES, ABILITY_VALUES } from '../data/abilities';
import { resetOneRule, useVeto } from './rules/manager';
import type { GameState } from './types';

export function useAbility(s: GameState): boolean {
  const p = s.player;
  const id = p.ability;
  if (p.abilityUses <= 0) {
    s.events.push({ type: 'abilityFailed', id, reason: 'もう使えない' });
    return false;
  }
  switch (id) {
    case 'reset':
      if (!resetOneRule(s)) {
        s.events.push({ type: 'abilityFailed', id, reason: '解除するルールがない' });
        return false;
      }
      break;
    case 'badge':
      p.shieldLeft = ABILITY_VALUES.badgeSec;
      break;
    case 'veto':
      if (p.vetoArmed) {
        s.events.push({ type: 'abilityFailed', id, reason: '準備済み' });
        return false;
      }
      useVeto(s);
      break;
    case 'timeStop':
      s.timeStopLeft = ABILITY_VALUES.timeStopSec;
      break;
  }
  p.abilityUses--;
  s.stats.abilityUses++;
  s.events.push({ type: 'abilityUsed', id });
  return true;
}

export function abilityName(s: GameState): string {
  return ABILITIES[s.player.ability].name;
}
