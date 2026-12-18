/**
 * シード付き乱数（mulberry32）。Math.random() はロジック内で使わない。
 * 同じシードからは必ず同じ数列が出る（§12 ランダムシード）。
 */
export type Rng = {
  /** 0 以上 1 未満 */
  next(): number;
  /** min 以上 max 未満 */
  range(min: number, max: number): number;
  /** 0 以上 n 未満の整数 */
  int(n: number): number;
  /** 現在の内部状態（保存・再現用） */
  state(): number;
};

export function createRng(seed: number): Rng {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (n) => Math.floor(next() * n),
    state: () => s,
  };
}

/** 通常プレイ用のシード（ここだけは端末の乱数を使ってよい） */
export function randomSeed(): number {
  return Math.floor(Math.random() * 0xffffffff) >>> 0;
}
