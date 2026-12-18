/**
 * プレイヤーの行動を監視する（BehaviorMonitor。§7・MASTER_PROMPT STEP 4 / 6-3）。
 * 監視して条件を満たした行動を「候補」として state.behavior.candidates に積むだけで、
 * ルールの発動や制限の確認はしない（それは RuleManager の仕事）。
 */
import { BEHAVIOR_LIMITS as L, type BehaviorId } from '../../data/behaviors';
import type { BehaviorState, GameInput, GameState } from '../types';

export function createBehaviorState(): BehaviorState {
  return {
    attackPresses: [],
    abilityPresses: [],
    killTimes: [],
    stayAnchorX: Number.NaN,
    stayStart: 0,
    dirSign: 0,
    dirStart: 0,
    lastKillAt: 0,
    passedAtLastKill: 0,
    candidates: [],
    triggered: [],
    lastReactionAt: -Infinity,
  };
}

function notify(s: GameState, id: BehaviorId) {
  const b = s.behavior;
  if (b.triggered.includes(id) || b.candidates.some((c) => c.id === id)) return;
  b.candidates.push({ id, at: s.elapsed });
  s.events.push({ type: 'behavior', id });
}

const prune = (list: number[], now: number, windowSec: number) => {
  while (list.length && now - list[0] > windowSec) list.shift();
};

/** このステップの入力と結果を見て記録する（engine.step の最後に呼ぶ） */
export function observe(s: GameState, input: GameInput) {
  const b = s.behavior;
  const now = s.elapsed;
  const p = s.player;

  // 攻撃連打：5 秒間に 8 回以上押した
  for (let i = 0; i < input.attackPressed; i++) b.attackPresses.push(now);
  prune(b.attackPresses, now, L.mash.windowSec);
  if (b.attackPresses.length >= L.mash.count) {
    notify(s, 'mash');
    b.attackPresses = [];
  }

  // 特殊能力連発：10 秒間に 2 回以上押した（使い切った後に押した分も数える）
  for (let i = 0; i < input.abilityPressed; i++) b.abilityPresses.push(now);
  prune(b.abilityPresses, now, L.abilitySpam.windowSec);
  if (b.abilityPresses.length >= L.abilitySpam.count) {
    notify(s, 'abilitySpam');
    b.abilityPresses = [];
  }

  // 同じ場所に滞在：6 秒以上、半径 24 以内から動かない
  if (Number.isNaN(b.stayAnchorX) || Math.abs(p.x - b.stayAnchorX) > L.camping.radius) {
    b.stayAnchorX = p.x;
    b.stayStart = now;
  } else if (now - b.stayStart >= L.camping.sec) {
    notify(s, 'camping');
    b.stayStart = now;
  }

  // 同じ方向へ移動：4 秒以上、同じ向きに動き続けた
  if (p.facing === 0 || p.facing !== b.dirSign) {
    b.dirSign = p.facing;
    b.dirStart = now;
  } else if (now - b.dirStart >= L.oneWay.sec) {
    notify(s, 'oneWay');
    b.dirStart = now;
  }

  // 敵を連続撃破：8 秒間に 5 体以上倒した
  for (const ev of s.events) {
    if (ev.type !== 'kill') continue;
    b.killTimes.push(now);
    b.lastKillAt = now;
    b.passedAtLastKill = s.stats.enemiesPassed;
  }
  prune(b.killTimes, now, L.killStreak.windowSec);
  if (b.killTimes.length >= L.killStreak.count) {
    notify(s, 'killStreak');
    b.killTimes = [];
  }

  // 敵を倒さず回避：10 秒間 1 体も倒さず、その間に 3 体以上をやり過ごした
  if (now - b.lastKillAt >= L.pacifist.sec && s.stats.enemiesPassed - b.passedAtLastKill >= L.pacifist.minPassed) {
    notify(s, 'pacifist');
    b.lastKillAt = now;
    b.passedAtLastKill = s.stats.enemiesPassed;
  }
}
