import type { CharacterId, EnemyKindId, ObstacleKindId } from '../data/entities';
import type { SkinId } from '../data/skins';
import type { AbilityId } from '../data/abilities';
import type { BehaviorId } from '../data/behaviors';
import type { RuleId } from '../data/rules';
import type { Rng } from './rng';

export type GameStatus = 'playing' | 'cleared' | 'gameover';

/** 1 ステップ分の入力。画面側（タッチ・キー・ボタン）がこの形にまとめて渡す */
export type GameInput = {
  /** キー・ボタンでの左右（-1 左 〜 1 右）。ドラッグ中は無視 */
  moveAxis: number;
  /** ドラッグ中か */
  dragActive: boolean;
  /** 前のステップから指が動いた量（ワールド座標。右が正） */
  dragDx: number;
  /** このステップで攻撃ボタンが押された回数 */
  attackPressed: number;
  /** 攻撃ボタンを押し続けているか（連射） */
  attackHeld: boolean;
  /** このステップで特殊能力ボタンが押された回数 */
  abilityPressed: number;
};

export const NO_INPUT: GameInput = {
  moveAxis: 0,
  dragActive: false,
  dragDx: 0,
  attackPressed: 0,
  attackHeld: false,
  abilityPressed: 0,
};

/** 上下の向き。1 = ふつう（上から下へ流れる）、-1 = 重力反転（下から上へ） */
export type Gravity = 1 | -1;

export type Bullet = { active: boolean; x: number; y: number; dir: Gravity };

export type Enemy = {
  active: boolean;
  kind: EnemyKindId;
  lane: number;
  baseX: number;
  x: number;
  y: number;
  /** 進む向き（1 = 下へ、-1 = 上へ） */
  dir: Gravity;
  hp: number;
  age: number;
  /** 被弾の点滅用（秒） */
  flash: number;
  /** 敵味方逆転で味方になった */
  friendly: boolean;
};

export type Obstacle = { active: boolean; kind: ObstacleKindId; lane: number; x: number; y: number; dir: Gravity };

/**
 * 補正値。基本値（config.ts）は変えず、発動中のルールの補正を毎ステップ最初から合成し直す。
 * そのため、ルールを 1 つ解除しても他のルールの効果は消えない（MASTER_PROMPT STEP 2）。
 * 例：速度を上げるルールが 2 つあれば倍率は掛け算になり、1 つ解除すると 1 つ分に戻る。
 */
export type Modifiers = {
  /** 床・敵・障害物の速さの倍率 */
  speedMul: number;
  /** 自機の速さの倍率 */
  playerSpeedMul: number;
  attackEnabled: boolean;
  /** 左右反転 */
  invertX: boolean;
  /** 敵の大きさ（目標値。実際の値は fx.enemyScale がなめらかに追いかける） */
  enemyScale: number;
  gravity: Gravity;
  /** 分身を出す */
  clones: boolean;
  /** 床が抜ける列 */
  holeLanes: number[];
  /** 穴が開ききっている（ダメージがある） */
  holesOpen: boolean;
  /** ゴールが逃げている */
  goalEscape: boolean;
  /** 画面の傾き（度。目標値） */
  rotationDeg: number;
  /** 新しく出るザコ社員が味方になる確率 */
  friendlyRate: number;
  /** 敵の出現頻度の倍率（敵大量発生） */
  spawnRateMul: number;
  /** ザコ社員だけを出す（敵大量発生） */
  zakoOnly: boolean;
};

/** ルールの効果をなめらかに切り替えるための、現在の値 */
export type Fx = {
  enemyScale: number;
  rotationDeg: number;
  /** ゴールが逃げた距離 */
  goalOffset: number;
  /** 今の重力（mods.gravity と違えば、切り替え処理を行う） */
  gravity: Gravity;
};

/** ルールごとの抽選時に決める値（床消失の列、画面回転の向き など） */
export type RuleParams = { lanes?: number[]; sign?: 1 | -1 };

export type ActiveRule = { id: RuleId; startedAt: number; endsAt: number; params: RuleParams };
export type PendingRule = {
  id: RuleId;
  warnAt: number;
  startsAt: number;
  params: RuleParams;
  /** 行動反応で出たときの、きっかけの行動（ランダム抽選なら undefined） */
  reason?: BehaviorId;
};

export type RuleState = {
  active: ActiveRule[];
  /** 予告中のルール（約 2 秒後に発動） */
  pending: PendingRule | null;
  /** 次に抽選する時刻（経過秒） */
  nextDrawAt: number;
  /** 発動したルール（古い順） */
  history: RuleId[];
  /** このプレイで出会ったルール（重複なし・出た順） */
  encountered: RuleId[];
  /** このプレイで同時発動した組み合わせ（comboId） */
  combos: string[];
  /** 試験モード：この順でルールを 1 つずつ出す（通常プレイは null） */
  forced: RuleId[] | null;
};

export type GameEvent =
  | { type: 'shot' }
  | { type: 'hit'; x: number; y: number }
  | { type: 'kill'; x: number; y: number }
  | { type: 'befriend'; x: number; y: number }
  | { type: 'blocked'; x: number; y: number }
  | { type: 'poof'; x: number; y: number }
  | { type: 'damage'; hp: number; cause: 'hit' | 'fall' }
  | { type: 'ruleWarning'; id: RuleId }
  | { type: 'ruleStart'; id: RuleId }
  | { type: 'ruleEnd'; id: RuleId; survived: boolean }
  | { type: 'behavior'; id: BehaviorId }
  | { type: 'abilityUsed'; id: AbilityId }
  | { type: 'abilityFailed'; id: AbilityId; reason: string }
  | { type: 'ruleVetoed'; id: RuleId }
  | { type: 'ruleReset'; id: RuleId }
  | { type: 'clear' }
  | { type: 'gameover' };

export type GameStats = {
  kills: number;
  attacks: number;
  damageTaken: number;
  /** ルール突破数（ルールが終わるまで生き残った回数。SPEC_NOTES N-08） */
  rulesSurvived: number;
  /** 当たらずに画面外へ抜けた敵の数（Phase 3 の行動反応用） */
  enemiesPassed: number;
  /** 敵味方逆転で握手した数（撃破数にも含む） */
  befriended: number;
  /** 同時に発動していたルールの最大数（実績用） */
  maxSimultaneousRules: number;
  /** 行動反応で発動したルールのきっかけ（出た順） */
  reactions: BehaviorId[];
  /** 特殊能力を使った回数 */
  abilityUses: number;
  /** 左右反転中に生き残った合計秒数（実績用） */
  mirrorSec: number;
  /** 終了時に発動していたルールの数（実績「ルール 3 種類同時発動中にクリア」用） */
  rulesAtEnd: number;
  /** ルールごとの発動回数（図鑑の発動回数用） */
  ruleStarts: Partial<Record<RuleId, number>>;
};

/** BehaviorMonitor の記録（§7）。監視するだけで、ルールは発動させない */
export type BehaviorState = {
  attackPresses: number[];
  abilityPresses: number[];
  killTimes: number[];
  stayAnchorX: number;
  stayStart: number;
  dirSign: number;
  dirStart: number;
  lastKillAt: number;
  passedAtLastKill: number;
  /** 条件を満たした行動（RuleManager が制限を確認してから発動する） */
  candidates: { id: BehaviorId; at: number }[];
  /** 反応済みの行動（1 プレイ 1 回） */
  triggered: BehaviorId[];
  lastReactionAt: number;
};

export type GameState = {
  seed: number;
  rng: Rng;
  tick: number;
  /** 経過秒 */
  elapsed: number;
  /** 進んだ距離 */
  distance: number;
  status: GameStatus;
  player: {
    x: number;
    y: number;
    /** ドラッグ中の目標 x（ドラッグしていなければ null） */
    dragTarget: number | null;
    hp: number;
    invincibleLeft: number;
    attackCooldown: number;
    holdTimer: number;
    /** 直前の移動方向（-1/0/1）。描画の傾き用 */
    facing: number;
    /** 無敵社員証の残り秒数（被弾後の無敵とは別） */
    shieldLeft: number;
    /** 選んだ特殊能力と残り回数 */
    ability: AbilityId;
    abilityUses: number;
    /** ルール拒否権：次のルール変更を無効化する準備ができている */
    vetoArmed: boolean;
    /** 見た目（性能差なし。§11-2） */
    character: CharacterId;
    skin: SkinId;
  };
  /** 時間停止の残り秒数（敵・障害物・床が止まる） */
  timeStopLeft: number;
  /** ダメージを受けた時刻（DifficultyManager 用。直近だけ残す） */
  damageTimes: number[];
  behavior: BehaviorState;
  bullets: Bullet[];
  enemies: Enemy[];
  obstacles: Obstacle[];
  nextRowAt: number;
  /** ゴールの y（画面外なら null） */
  goalY: number | null;
  /** クリアまたはゲームオーバーになった経過秒 */
  endedAt: number | null;
  stats: GameStats;
  mods: Modifiers;
  fx: Fx;
  rules: RuleState;
  /** このステップで起きたこと（効果音・画面揺れ用）。毎ステップ作り直す */
  events: GameEvent[];
};
