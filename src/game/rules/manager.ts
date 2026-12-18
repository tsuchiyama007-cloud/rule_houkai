/**
 * ルールの開始・終了・重複確認を一元管理する（RuleManager。MASTER_PROMPT 6-1）。
 *
 * 1 ステップごとに：
 *   1. 時間切れのルールを終了（生き残っていればルール突破 +1）
 *   2. 予告中のルールの発動時刻なら発動（直後の即死を防ぐため、自機の近くの敵を片付ける）
 *   3. 抽選時刻なら抽選し、約 2 秒の予告を出す（§4-3）
 *   4. 発動中のルールから補正値（Modifiers）を最初から作り直す
 */
import { BEHAVIORS, REACTION_LIMITS, type BehaviorId } from '../../data/behaviors';
import { RULES, comboId, type RuleId } from '../../data/rules';
import { tuneDifficulty } from '../difficulty';
import { STAGE } from '../config';
import { clearNearPlayer } from '../spawner';
import type { ActiveRule, GameState, Modifiers, RuleState } from '../types';
import { EFFECTS } from './effects';
import { compatibleWithAll } from './compatibility';
import { drawRule } from './randomizer';

/** 予告から発動までの秒数（§4-3・§10-1） */
export const WARNING_SEC = 2;
/** 最初のルールの発動時刻（§4-2：0〜15 秒は通常プレイ） */
export const FIRST_RULE_AT: [number, number] = [15, 17];
/** 抽選できないときに延期する秒数（§6-3） */
export const POSTPONE_SEC = 1;
/** 発動直後に、この秒数以内に自機へ届く敵・障害物を片付ける（§10-2 変更直後の即死配置を禁止） */
export const SAFE_CLEAR_SEC = 0.9;
/** 浮動小数の誤差で 1 ステップ遅れないための余裕 */
const EPS = 1e-6;
/** 試験モードでの、ルールとルールの間の秒数 */
const FORCED_GAP_SEC = 2;

/** §4-2 その時刻に同時に発動してよいルールの数 */
export function maxRulesAt(elapsed: number): number {
  if (elapsed < 15) return 0;
  if (elapsed < 40) return 1;
  if (elapsed < 100) return 2;
  return 3;
}

/**
 * ルール変更の間隔（発動から次の発動まで）。§4-2 の「複数ルール区間」で実際に重なるよう、
 * 40 秒以降は短くする（SPEC_NOTES N-03）。上限（maxRulesAt）に達していれば抽選は延期される。
 */
export function ruleInterval(s: GameState, at: number): number {
  if (at < 40) return s.rng.range(15, 22);
  if (at < 70) return s.rng.range(6, 9);
  if (at < 100) return s.rng.range(5, 8);
  return s.rng.range(4, 6);
}

export function baseModifiers(): Modifiers {
  return {
    speedMul: 1,
    playerSpeedMul: 1,
    attackEnabled: true,
    invertX: false,
    enemyScale: 1,
    gravity: 1,
    clones: false,
    holeLanes: [],
    holesOpen: false,
    goalEscape: false,
    rotationDeg: 0,
    friendlyRate: 0,
    spawnRateMul: 1,
    zakoOnly: false,
  };
}

export function createRuleState(forced: RuleId[] | null, firstDrawAt: number): RuleState {
  return {
    active: [],
    pending: null,
    nextDrawAt: firstDrawAt,
    history: [],
    encountered: [],
    combos: [],
    forced: forced && forced.length ? [...forced] : null,
  };
}

/** 発動中のルールから補正値を作り直す */
export function computeModifiers(s: GameState): Modifiers {
  const m = baseModifiers();
  for (const r of s.rules.active) EFFECTS[r.id].modify?.(m, r, s);
  return m;
}

/** ゴールまでの残り秒数（基本速度で） */
function remainingSec(s: GameState): number {
  return Math.max(0, STAGE.goalDistance + s.fx.goalOffset - s.distance) / STAGE.scrollSpeed;
}

function endRule(s: GameState, r: ActiveRule, survived: boolean) {
  EFFECTS[r.id].end?.(s, r);
  if (survived) s.stats.rulesSurvived++;
  s.events.push({ type: 'ruleEnd', id: r.id, survived });
}

function startPending(s: GameState) {
  const p = s.rules.pending!;
  s.rules.pending = null;
  const def = RULES[p.id];
  const r: ActiveRule = { id: p.id, startedAt: s.elapsed, endsAt: s.elapsed + def.durationSec, params: p.params };
  s.rules.active.push(r);
  s.rules.history.push(p.id);
  if (!s.rules.encountered.includes(p.id)) s.rules.encountered.push(p.id);
  s.stats.ruleStarts[p.id] = (s.stats.ruleStarts[p.id] ?? 0) + 1;
  const ids = s.rules.active.map((a) => a.id);
  if (ids.length >= 2) {
    const c = comboId(ids);
    if (!s.rules.combos.includes(c)) s.rules.combos.push(c);
  }
  s.stats.maxSimultaneousRules = Math.max(s.stats.maxSimultaneousRules, ids.length);
  EFFECTS[p.id].start?.(s, r);
  clearNearPlayer(s, SAFE_CLEAR_SEC);
  s.events.push({ type: 'ruleStart', id: p.id });
}

function schedule(s: GameState, id: RuleId, reason?: BehaviorId) {
  // ルール拒否権：予告の時点で無効化する
  if (s.player.vetoArmed) {
    s.player.vetoArmed = false;
    s.rules.history.push(id); // 直後に同じルールが出ないように履歴には残す
    s.events.push({ type: 'ruleVetoed', id });
    return;
  }
  const startsAt = s.elapsed + WARNING_SEC;
  const params = EFFECTS[id].prepare?.(s) ?? {};
  s.rules.pending = { id, warnAt: s.elapsed, startsAt, params, reason };
  s.events.push({ type: 'ruleWarning', id });
}

/** 行動反応がいま発動できるか（§7-2）。'wait' は条件が整うまで待つ、'drop' は見送る */
export function reactionStatus(s: GameState, behavior: BehaviorId): 'ok' | 'wait' | 'drop' {
  const b = s.behavior;
  const id = BEHAVIORS[behavior].rule;
  const def = RULES[id];
  if (b.triggered.includes(behavior)) return 'drop'; // 同じ反応は 1 プレイ 1 回
  if (b.triggered.length >= REACTION_LIMITS.maxPerPlay) return 'drop'; // 1 プレイ最大 3 回
  if (s.elapsed < REACTION_LIMITS.startAfterSec) return 'wait';
  if (s.elapsed - b.lastReactionAt < REACTION_LIMITS.minIntervalSec) return 'wait'; // 間隔 12 秒以上
  if (s.rules.pending) return 'wait'; // 予告は 1 つずつ
  const active = s.rules.active.map((r) => r.id);
  if (active.includes(id)) return 'wait'; // 発動中の同じルールへの重複は禁止
  if (s.rules.history[s.rules.history.length - 1] === id) return 'wait'; // 同じルールの連続発動は禁止（§6-3）
  if (!compatibleWithAll(id, active)) return 'wait';
  // 行動反応はランダムの上限より 1 つ多くまで重ねてよい（ただし最大 3。SPEC_NOTES N-25）
  const startsAt = s.elapsed + WARNING_SEC;
  if (s.rules.active.filter((a) => a.endsAt > startsAt).length >= Math.min(3, maxRulesAt(startsAt) + 1)) return 'wait';
  if (s.player.hp <= 1 && def.stars === 3) return 'wait'; // HP 1 では危険な反応を延期
  if (def.minRemainingSec > 0 && remainingSec(s) < def.minRemainingSec) return 'drop';
  if (remainingSec(s) < WARNING_SEC + 1) return 'drop';
  return 'ok';
}

/** BehaviorMonitor が見つけた候補を、制限を確認してから発動（予告）する */
function tryReaction(s: GameState) {
  const b = s.behavior;
  if (s.rules.forced) return; // 試験モードでは行動反応を出さない
  b.candidates = b.candidates.filter((c) => s.elapsed - c.at <= REACTION_LIMITS.candidateTtlSec);
  for (const c of [...b.candidates]) {
    const st = reactionStatus(s, c.id);
    if (st === 'wait') continue;
    b.candidates = b.candidates.filter((x) => x !== c);
    if (st === 'drop') continue;
    b.triggered.push(c.id);
    b.lastReactionAt = s.elapsed;
    s.stats.reactions.push(c.id);
    schedule(s, BEHAVIORS[c.id].rule, c.id);
    return;
  }
}

function tryDraw(s: GameState) {
  const rs = s.rules;
  if (rs.pending || s.elapsed + EPS < rs.nextDrawAt) return;

  if (rs.forced) {
    // 試験モード：1 つずつ順番に出す
    if (rs.active.length > 0) return;
    const id = rs.forced.shift()!;
    rs.forced.push(id);
    schedule(s, id);
    rs.nextDrawAt = Infinity; // 終了時に設定し直す
    return;
  }

  const startsAt = s.elapsed + WARNING_SEC;
  // ゴール直前は新しいルールを出さない
  if (remainingSec(s) < WARNING_SEC + 1) {
    rs.nextDrawAt = Infinity;
    return;
  }
  // 同時発動数が上限なら延期（§6-3）
  if (rs.active.filter((a) => a.endsAt > startsAt).length >= Math.min(3, maxRulesAt(startsAt))) {
    rs.nextDrawAt = s.elapsed + POSTPONE_SEC;
    return;
  }
  const id = drawRule(
    {
      elapsed: s.elapsed,
      hp: s.player.hp,
      active: rs.active.map((a) => a.id),
      history: rs.history,
      remainingSec: remainingSec(s),
      star3Mul: tuneDifficulty(s).star3Mul,
    },
    s.rng,
  );
  if (!id) {
    rs.nextDrawAt = s.elapsed + POSTPONE_SEC;
    return;
  }
  schedule(s, id);
  rs.nextDrawAt = startsAt + ruleInterval(s, startsAt) - WARNING_SEC;
}

/** ルールを 1 ステップ進める（engine.step の最初に呼ぶ） */
export function updateRules(s: GameState) {
  const rs = s.rules;
  // 1. 終了
  const ending = rs.active.filter((r) => s.elapsed + EPS >= r.endsAt);
  if (ending.length) {
    rs.active = rs.active.filter((r) => s.elapsed + EPS < r.endsAt);
    for (const r of ending) endRule(s, r, true);
    if (rs.forced && rs.active.length === 0) rs.nextDrawAt = s.elapsed + FORCED_GAP_SEC;
  }
  // 2. 発動
  if (rs.pending && s.elapsed + EPS >= rs.pending.startsAt) startPending(s);
  // 3. 行動反応 → ランダム抽選・予告
  tryReaction(s);
  tryDraw(s);
  // 4. 補正値
  s.mods = computeModifiers(s);
}

/** クリア・ゲームオーバー時に、発動中のルールを終わらせる（クリアならルール突破に数える） */
export function finishRules(s: GameState, cleared: boolean) {
  const list = s.rules.active;
  s.rules.active = [];
  s.rules.pending = null;
  for (const r of list) endRule(s, r, cleared);
  s.mods = computeModifiers(s);
}

/** リセットボタン：発動中のルールを 1 つ解除する（残り時間が一番長いもの）。解除したら true */
export function resetOneRule(s: GameState): RuleId | null {
  if (s.rules.active.length === 0) return null;
  const target = [...s.rules.active].sort((a, b) => b.endsAt - a.endsAt)[0];
  s.rules.active = s.rules.active.filter((r) => r !== target);
  EFFECTS[target.id].end?.(s, target);
  s.events.push({ type: 'ruleReset', id: target.id });
  s.mods = computeModifiers(s);
  return target.id;
}

/** ルール拒否権：予告中のルールがあれば止める。なければ次のルール変更を無効化する準備をする */
export function useVeto(s: GameState): RuleId | 'armed' {
  const p = s.rules.pending;
  if (p) {
    s.rules.pending = null;
    s.rules.history.push(p.id);
    s.events.push({ type: 'ruleVetoed', id: p.id });
    return p.id;
  }
  s.player.vetoArmed = true;
  return 'armed';
}
