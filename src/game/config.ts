/**
 * ゲームの数値はここに集める（GAME_SPEC の値＋ SPEC_NOTES.md の仮決め）。
 * 座標は「ワールド座標」：幅 360 × 高さ 640 の縦長の箱。画面の大きさに合わせて拡大縮小して描く。
 * y は下向きが正。敵・障害物は上（y が小さい）から下へ流れてくる。
 */
export const WORLD_W = 360;
export const WORLD_H = 640;

/** 固定時間ステップ（秒）。同じシード・同じ入力なら同じ展開になるよう、ロジックは必ずこの刻みで進める。 */
export const STEP = 1 / 60;

export const PLAYER = {
  /** プレイヤーの y（画面下部付近に固定。§2-1） */
  y: 540,
  /** 重力反転中のプレイヤーの y（画面上部。HUD の下） */
  yTop: 150,
  /** 重力反転で上下に移るときの速さ（約 2 秒で移動）。移動中は無敵 */
  flipSpeed: 220,
  /** 見た目の大きさ */
  size: 40,
  /** 当たり判定（見た目より少し小さくして理不尽さを減らす） */
  hitW: 22,
  hitH: 28,
  /** 左右移動の最高速度（ワールド座標/秒）。ドラッグもキーもこの速さで追いかける */
  maxSpeed: 620,
  /** キー・ボタン操作のときの速度 */
  keySpeed: 300,
  /** 移動できる範囲（画面内に制限。§3-1） */
  minX: 24,
  maxX: WORLD_W - 24,
} as const;

/** §9 HP・ダメージ */
export const HEALTH = {
  max: 3,
  invincibleSec: 1.2,
} as const;

/** §3-2 攻撃 */
export const ATTACK = {
  /** 攻撃の間隔（クールダウン） */
  cooldownSec: 0.22,
  /** ボタンを押しっぱなしのときの連射間隔 */
  holdIntervalSec: 0.32,
  bulletSpeed: 640,
  bulletW: 8,
  bulletH: 16,
  damage: 1,
} as const;

/** ステージ（距離で判定。SPEC_NOTES N-05） */
export const STAGE = {
  /** 基本の進む速さ（ワールド座標/秒）。背景・障害物はこの速さで下へ流れる */
  scrollSpeed: 100,
  /** ゴールまでの距離。基本速度でちょうど 120 秒（§2 基本プレイ時間） */
  goalDistance: 100 * 120,
  /** 開始直後は何も出さない秒数（安全装置） */
  safeStartSec: 2,
  /** ゴール前の何秒ぶんは出現を止める（ゴール区間） */
  goalQuietSec: 4,
  /** 敵・障害物を並べる列の数。1 行に置くのは最大 3 列（必ず 2 列以上空ける＝回避不能を作らない） */
  lanes: 5,
  maxFilledLanes: 3,
} as const;

/** ルールの効果がなめらかに切り替わる速さ（1 秒あたり） */
export const FX_RATE = {
  enemyScale: 1.5,
  rotationDeg: 24,
  /** ゴールが逃げる速さ・戻る速さ（距離/秒）と上限 */
  goalEscape: 60,
  goalReturn: 150,
  goalMaxOffset: 650,
} as const;

/** §14 スコア（後から調整できるようにここに集める） */
export const SCORE = {
  perSecond: 10,
  perKill: 50,
  perRuleSurvived: 100,
  clearBonus: 1000,
  perHpLeft: 200,
} as const;

/** §8-1 時間ごとの難易度（1〜10）。15 秒ごとに 1 上がり、105 秒以降は 8 */
export function difficultyAt(elapsedSec: number): number {
  return Math.min(8, 1 + Math.floor(Math.max(0, elapsedSec) / 15));
}
