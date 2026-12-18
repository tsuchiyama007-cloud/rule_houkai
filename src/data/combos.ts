/**
 * 名前の付いた組み合わせ（§11-1「珍しい組み合わせには特別な説明を付ける」）。
 * キーは comboId（ルール ID を並べ替えて + でつないだもの）。ここに無い組み合わせは通常の説明になる。
 */
import { comboId, type RuleId } from './rules';

export type NamedCombo = { ids: RuleId[]; name: string; description: string; rare: boolean };

const LIST: NamedCombo[] = [
  { ids: ['mirror', 'turbo'], name: '暴走ハンドル', description: '速いうえに逆。指先だけが頼り。', rare: false },
  { ids: ['gravity', 'mirror'], name: '天地左右崩壊', description: '上も下も右も左も信じられない。', rare: true },
  { ids: ['giant', 'swarm'], name: '巨大社員の行進', description: 'でかいのが大量に来る。撃て。とにかく撃て。', rare: true },
  { ids: ['clone', 'mirror'], name: 'どれが自分？', description: '分身が逆に動いて見える。▼だけを見ろ。', rare: false },
  { ids: ['goalEscape', 'turbo'], name: '全力鬼ごっこ', description: 'ゴールが逃げ、こちらも全力。追いつけるか。', rare: false },
  { ids: ['rotate', 'turbo'], name: 'ジェットコースター', description: '傾いたまま猛スピード。酔う前にゴールへ。', rare: true },
  { ids: ['giant', 'noAttack'], name: '見上げるしかない', description: '巨大な敵を前に、手も足も出ない。', rare: false },
  { ids: ['giant', 'traitor'], name: 'でっかい友達', description: '味方も巨大化。握手の手も大きい。', rare: false },
  { ids: ['floor', 'giant'], name: '巨人と奈落', description: '足場は減り、敵は増す。隙間を探せ。', rare: true },
  { ids: ['clone', 'gravity'], name: '逆さま分身', description: '逆さまの自分がうろうろ。夢ではない。', rare: true },
  { ids: ['floor', 'turbo'], name: '崩れる高速道路', description: '穴に向かって全速前進。', rare: true },
  { ids: ['goalEscape', 'noAttack'], name: '丸腰マラソン', description: '撃てない。ゴールは逃げる。走るしかない。', rare: false },
];

export const NAMED_COMBOS: Record<string, NamedCombo> = Object.fromEntries(LIST.map((c) => [comboId(c.ids), c]));

/** 3 つ以上の組み合わせ（どれでも珍しい） */
export const TRIPLE_COMBO = { name: '三重崩壊', description: 'ルールが 3 つ重なった。ゲームはもう、ゲームの形をしていない。' };
