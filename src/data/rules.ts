/**
 * ルールの定義（RuleData。Unity の ScriptableObject の代わり）。
 * 新しいルールは、ここに 1 件足し、src/game/rules/effects.ts に効果を 1 つ足すだけで追加できる。
 * 継続時間：§4-4／★：SPEC_NOTES N-07／同時発動禁止：N-08（src/game/rules/compatibility.ts）
 */
export type RuleId =
  | 'mirror'
  | 'turbo'
  | 'gravity'
  | 'traitor'
  | 'noAttack'
  | 'giant'
  | 'clone'
  | 'floor'
  | 'goalEscape'
  | 'rotate'
  | 'swarm';

export type RuleDef = {
  id: RuleId;
  /** 表示名 */
  name: string;
  /** 説明文（予告・図鑑で表示） */
  description: string;
  /** 攻略のヒント（予告で表示） */
  hint: string;
  /** 予告の大きな文字（§4-3） */
  warning: string;
  /** 予告・発動中の表示に使う記号 */
  icon: string;
  /** 表示色 */
  color: string;
  /** 難易度 ★1〜3（★3 は HP が少ないと抽選しない） */
  stars: 1 | 2 | 3;
  /** 継続時間（秒） */
  durationSec: number;
  /** 抽選ウェイト（大きいほど出やすい） */
  weight: number;
  /**
   * 発動条件：ゴールまでの残り秒数がこれ以上のときだけ抽選する（0 なら制限なし）。
   * 重力反転などはゴール直前に出すと理不尽になるため。
   */
  minRemainingSec: number;
  /** 行動反応でしか出ないルール（ランダム抽選の対象外。§7-1 敵大量発生） */
  reactionOnly?: boolean;
};

export const RULES: Record<RuleId, RuleDef> = {
  mirror: {
    id: 'mirror',
    name: '左右反転',
    description: '左に動かすと右へ、右に動かすと左へ進む。',
    hint: '指は逆に動かせ！',
    warning: '左右反転まであと2秒！',
    icon: '⇄',
    color: '#A66CFF',
    stars: 1,
    durationSec: 8,
    weight: 10,
    minRemainingSec: 0,
  },
  turbo: {
    id: 'turbo',
    name: '超高速',
    description: '自分も敵も床も 1.5 倍速。ゴールも早く近づく。',
    hint: '早めに避けろ！',
    warning: '全部が速くなるぞ！',
    icon: '≫',
    color: '#FF8C42',
    stars: 2,
    durationSec: 8,
    weight: 9,
    minRemainingSec: 0,
  },
  gravity: {
    id: 'gravity',
    name: '重力反転',
    description: '上下が逆さまに。自分は画面の上へ、敵は下からやってくる。',
    hint: '移動中は無敵！落ち着いて',
    warning: '重力が逆になるぞ！',
    icon: '⇅',
    color: '#3BCEAC',
    stars: 3,
    durationSec: 7,
    weight: 7,
    minRemainingSec: 14,
  },
  traitor: {
    id: 'traitor',
    name: '敵味方逆転',
    description: '一部のザコ社員が味方に！緑の社員に触れると握手（撃破扱い）。部長は敵のまま。',
    hint: '緑の社員にタッチ！',
    warning: '敵が寝返った…！？',
    icon: '♡',
    color: '#5DD39E',
    stars: 2,
    durationSec: 10,
    weight: 8,
    minRemainingSec: 0,
  },
  noAttack: {
    id: 'noAttack',
    name: '攻撃禁止',
    description: '攻撃ボタンが使えない。倒さずに避けて進め。',
    hint: '逃げる準備をしろ！',
    warning: '攻撃禁止！逃げる準備をしろ！',
    icon: '🚫',
    color: '#EE4266',
    stars: 1,
    durationSec: 8,
    weight: 10,
    minRemainingSec: 0,
  },
  giant: {
    id: 'giant',
    name: '敵巨大化',
    description: '敵がでかくなる。当たり判定もでかい。',
    hint: '空いている列を探せ！',
    warning: '敵が巨大化するぞ！',
    icon: '⬆',
    color: '#FF5E5B',
    stars: 2,
    durationSec: 10,
    weight: 9,
    minRemainingSec: 0,
  },
  clone: {
    id: 'clone',
    name: '分身モード',
    description: '自分の分身が現れて左右にうろうろ。分身に当たっても平気。本体は ▼ の下。',
    hint: '▼ が本体！',
    warning: '分身の術！？',
    icon: '👥',
    color: '#4EA8DE',
    stars: 1,
    durationSec: 10,
    weight: 9,
    minRemainingSec: 0,
  },
  floor: {
    id: 'floor',
    name: '床消失',
    description: '光った列の床が抜ける。穴の上にいるとダメージ。',
    hint: '光った列から離れろ！',
    warning: '床が抜けるぞ！',
    icon: '▦',
    color: '#8D6A9F',
    stars: 3,
    durationSec: 7,
    weight: 7,
    minRemainingSec: 10,
  },
  goalEscape: {
    id: 'goalEscape',
    name: 'ゴール逃亡',
    description: 'ゴールが逃げ出す。しばらくすると疲れて戻ってくる。',
    hint: 'あきらめず進め！',
    warning: 'ゴールが逃げ出した！',
    icon: '🏃',
    color: '#FFD23F',
    stars: 2,
    durationSec: 12,
    weight: 8,
    minRemainingSec: 0,
  },
  rotate: {
    id: 'rotate',
    name: '画面回転',
    description: 'ゲーム画面が傾く。操作はそのまま。',
    hint: '操作はいつもどおり！',
    warning: '画面が傾くぞ！',
    icon: '↻',
    color: '#F15BB5',
    stars: 3,
    durationSec: 7,
    weight: 7,
    minRemainingSec: 0,
  },
  swarm: {
    id: 'swarm',
    name: '敵大量発生',
    description: '避けてばかりいると、ザコ社員が大量にやってくる。',
    hint: '撃ちまくれ！',
    warning: '敵が大量にやってくる！',
    icon: '👾',
    color: '#9B5DE5',
    stars: 2,
    durationSec: 8,
    weight: 0,
    minRemainingSec: 0,
    reactionOnly: true,
  },
};

export const RULE_IDS = Object.keys(RULES) as RuleId[];
/** ランダム抽選の対象（§5 の初期ルール 10 種類） */
export const RANDOM_RULE_IDS = RULE_IDS.filter((id) => !RULES[id].reactionOnly);

/** 組み合わせの ID（並び順に依存しない） */
export function comboId(ids: RuleId[]): string {
  return [...ids].sort().join('+');
}
