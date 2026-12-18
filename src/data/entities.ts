/**
 * 敵・障害物の定義（Unity の ScriptableObject の代わり）。
 * 新しい種類はここに 1 件足し、spawner の出現表に ID を加えるだけで出せるようにする。
 * 当たり判定（hitW / hitH）は見た目（w / h）と別に持つ。
 */
export type EnemyKindId = 'zako' | 'bucho';
export type ObstacleKindId = 'box';

export type EnemyKind = {
  id: EnemyKindId;
  name: string;
  /** 倒すのに必要な攻撃回数（§3-2「敵の種類によって必要な攻撃回数を変える」） */
  hp: number;
  w: number;
  h: number;
  hitW: number;
  hitH: number;
  /** 背景より速く降りてくる分（ワールド座標/秒） */
  extraSpeed: number;
  /** 左右の揺れ幅（0 なら揺れない） */
  swayAmp: number;
  swayHz: number;
};

export type ObstacleKind = {
  id: ObstacleKindId;
  name: string;
  w: number;
  h: number;
  hitW: number;
  hitH: number;
  /** 攻撃で壊せるか */
  breakable: boolean;
};

export const ENEMIES: Record<EnemyKindId, EnemyKind> = {
  zako: {
    id: 'zako',
    name: 'ザコ社員',
    hp: 1,
    w: 38,
    h: 42,
    hitW: 28,
    hitH: 34,
    extraSpeed: 50,
    swayAmp: 0,
    swayHz: 0,
  },
  bucho: {
    id: 'bucho',
    name: '部長',
    hp: 3,
    w: 50,
    h: 54,
    hitW: 40,
    hitH: 46,
    extraSpeed: 22,
    swayAmp: 12,
    swayHz: 0.8,
  },
};

export const OBSTACLES: Record<ObstacleKindId, ObstacleKind> = {
  box: {
    id: 'box',
    name: '壊せない段ボール',
    w: 56,
    h: 48,
    hitW: 50,
    hitH: 42,
    breakable: false,
  },
};

/** キャラクター（§11-2。性能差なし・見た目のみ）。unlockBy の実績を取ると使えるようになる */
export type CharacterId = 'salaryman' | 'baby' | 'chicken' | 'toilet';
export type CharacterDef = { id: CharacterId; name: string; description: string; unlockBy: string | null };
export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  salaryman: { id: 'salaryman', name: '普通の社員', description: 'どこにでもいる社員。今日も定時を目指す。', unlockBy: null },
  baby: { id: 'baby', name: '巨大な赤ちゃん', description: 'なぜか会社にいる。泣かない。', unlockBy: 'firstClear' },
  chicken: { id: 'chicken', name: 'ニワトリ人間', description: '争いを好まない。朝は早い。', unlockBy: 'pacifistClear' },
  toilet: { id: 'toilet', name: '歩くトイレ', description: 'すべてのルールを見届けた者の姿。', unlockBy: 'allRules' },
};
export const CHARACTER_IDS = Object.keys(CHARACTERS) as CharacterId[];
