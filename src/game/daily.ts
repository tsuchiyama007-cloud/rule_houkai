/**
 * デイリーチャレンジ（§11-4・§12）。
 * 全プレイヤー共通：日本時間の日付から同じシードを作り、特殊能力も日替わりで固定する（条件をそろえるため）。
 * キャラクター・スキンは見た目だけなので自由。
 */
import { ABILITY_IDS, type AbilityId } from '../data/abilities';

/** 日本時間（UTC+9）の日付 "YYYY-MM-DD"。端末の時刻設定やタイムゾーンに左右されない */
export function dailyKey(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

/** 文字列から 32bit のシード（FNV-1a）。どの端末・ブラウザでも同じ値になる */
export function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function dailySeed(key: string): number {
  return hashSeed(`rule-houkai/daily/${key}`);
}

export function dailyAbility(key: string): AbilityId {
  return ABILITY_IDS[hashSeed(`ability/${key}`) % ABILITY_IDS.length];
}

/** "2026-12-18" → "12/18" */
export function shortDate(key: string): string {
  const [, m, d] = key.split('-');
  return `${Number(m)}/${Number(d)}`;
}

/** key から n 日前の key */
export function daysBefore(key: string, n: number): string {
  const t = Date.parse(`${key}T00:00:00Z`) - n * 86400 * 1000;
  return new Date(t).toISOString().slice(0, 10);
}
