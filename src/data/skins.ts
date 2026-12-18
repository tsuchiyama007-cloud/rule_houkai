/** スキン（見た目の色違い。性能差なし）。実績で解放する */
export type SkinId = 'standard' | 'gold' | 'neon';

export type SkinDef = {
  id: SkinId;
  name: string;
  /** キャラクターの主な色（スーツ・体）を置き換える色。null ならキャラクター本来の色 */
  main: string | null;
  /** 差し色（ネクタイ・とさか など） */
  accent: string | null;
  /** 光るふち取り */
  glow: string | null;
};

export const SKINS: Record<SkinId, SkinDef> = {
  standard: { id: 'standard', name: 'いつもの', main: null, accent: null, glow: null },
  gold: { id: 'gold', name: 'ゴールド', main: '#E8B923', accent: '#FFF4C2', glow: '#FFD23F' },
  neon: { id: 'neon', name: 'ネオン', main: '#7B2FF7', accent: '#00F5D4', glow: '#F15BB5' },
};

export const SKIN_IDS = Object.keys(SKINS) as SkinId[];
