/**
 * 各ルールの効果（§5）。ルールは互いに独立しており、次の 4 つだけを持つ。
 *   prepare：予告の開始時に、ルールごとの値（床が抜ける列など）を決める
 *   start  ：発動した瞬間の処理（味方化・盤面の片付けなど）
 *   modify ：発動中、毎ステップ補正値（Modifiers）に効果を足す。解除すると自然に元へ戻る
 *   end    ：終了時の処理
 * ゲームの基本値（config.ts）や他のルールの効果を直接書き換えない。
 */
import type { RuleId } from '../../data/rules';
import { STAGE } from '../config';
import { poofAll } from '../spawner';
import type { ActiveRule, GameState, Modifiers, RuleParams } from '../types';

export type RuleEffect = {
  prepare?: (s: GameState) => RuleParams;
  start?: (s: GameState, r: ActiveRule) => void;
  modify?: (m: Modifiers, r: ActiveRule, s: GameState) => void;
  end?: (s: GameState, r: ActiveRule) => void;
};

/** 超高速の倍率（§5-2） */
export const TURBO_MUL = 1.5;
/** 敵巨大化の倍率 */
export const GIANT_SCALE = 1.6;
/** 画面回転の角度（初期実装では小さく。§5-10） */
export const ROTATE_DEG = 10;
/** 床消失：抜ける前にヒビが入っている秒数（この間はダメージなし） */
export const FLOOR_CRUMBLE_SEC = 1;
/** 敵大量発生：出現頻度の倍率 */
export const SWARM_RATE = 2;
/** 敵味方逆転：味方になる確率 */
export const TRAITOR_RATE = 0.5;

export const EFFECTS: Record<RuleId, RuleEffect> = {
  // 5-1 左右反転：入力の向きを逆にする（2 つ重なれば元に戻る）
  mirror: {
    modify: (m) => {
      m.invertX = !m.invertX;
    },
  },

  // 5-2 超高速：自機・敵・障害物・床を 1.5 倍に
  turbo: {
    modify: (m) => {
      m.speedMul *= TURBO_MUL;
      m.playerSpeedMul *= TURBO_MUL;
    },
  },

  // 5-3 重力反転：自機は上へ、敵は下から。切り替えは engine が行う（移動中は無敵・盤面を片付ける）
  gravity: {
    modify: (m) => {
      m.gravity = m.gravity === 1 ? -1 : 1;
    },
  },

  // 5-4 敵味方逆転：画面内のザコ社員の一部と、発動中に出るザコ社員の一部が味方になる
  traitor: {
    start: (s) => {
      for (const e of s.enemies) {
        if (e.active && e.kind === 'zako' && s.rng.next() < TRAITOR_RATE) e.friendly = true;
      }
    },
    modify: (m) => {
      m.friendlyRate = Math.max(m.friendlyRate, TRAITOR_RATE);
    },
    // 終了しても、味方になった社員は画面外へ出るまで味方のまま（急に敵に戻ると理不尽なため）
  },

  // 5-5 攻撃禁止
  noAttack: {
    modify: (m) => {
      m.attackEnabled = false;
    },
  },

  // 5-6 敵巨大化：見た目と当たり判定を同じ倍率で大きくする（fx.enemyScale がなめらかに追いかける）
  giant: {
    modify: (m) => {
      m.enemyScale *= GIANT_SCALE;
    },
  },

  // 5-7 分身モード：見た目だけ（当たり判定なし）。本体には ▼ 印
  clone: {
    modify: (m) => {
      m.clones = true;
    },
  },

  // 5-8 床消失：予告の時点で抜ける列を決めて光らせる。発動時に盤面を片付け、1 秒ヒビ → 穴
  floor: {
    prepare: (s) => {
      const count = 1 + s.rng.int(2); // 1〜2 列（必ず 3 列以上は残る）
      const lanes: number[] = [];
      while (lanes.length < count) {
        const l = s.rng.int(STAGE.lanes);
        if (!lanes.includes(l)) lanes.push(l);
      }
      return { lanes: lanes.sort() };
    },
    start: (s) => poofAll(s),
    modify: (m, r, s) => {
      for (const l of r.params.lanes ?? []) if (!m.holeLanes.includes(l)) m.holeLanes.push(l);
      if (s.elapsed >= r.startedAt + FLOOR_CRUMBLE_SEC) m.holesOpen = true;
    },
  },

  // 5-9 ゴール逃亡：ゴールが遠ざかる（上限あり）。終了後は戻ってくる（fx.goalOffset）
  goalEscape: {
    modify: (m) => {
      m.goalEscape = true;
    },
  },

  // 7-1 敵大量発生（行動反応専用）：ザコ社員だけが、ふだんの約 2 倍の頻度で出る（空き列の安全装置はそのまま）
  swarm: {
    modify: (m) => {
      m.spawnRateMul *= SWARM_RATE;
      m.zakoOnly = true;
    },
  },

  // 5-10 画面回転：ゲーム画面だけを傾ける（UI は傾けない）
  rotate: {
    prepare: (s) => ({ sign: s.rng.next() < 0.5 ? -1 : 1 }),
    modify: (m, r) => {
      m.rotationDeg += ROTATE_DEG * (r.params.sign ?? 1);
    },
  },
};
