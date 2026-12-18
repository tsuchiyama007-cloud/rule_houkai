/**
 * オンラインランキング用の自動ニックネーム（「さすらいの社員 #1234」）。
 * 名前は端末の ID から決まり、自分では入力しない（不適切な名前が出ない・個人情報を含まない）。
 * サーバーも同じ関数で名前を作り直すので、送られてきた名前は使わない。
 */
import { hashSeed } from '../game/daily';

const ADJ = [
  'さすらいの', '定時の', '残業中の', 'ねむい', '元気な', '迷える', '伝説の', 'ふつうの',
  '週末の', '無敵の', '寝坊した', '反転した', '逆さまの', 'でっかい', '小さな', 'ナゾの',
] as const;
const NOUN = [
  '社員', '部長', '新人', '課長', 'インターン', '赤ちゃん', 'ニワトリ', 'トイレ',
  '名刺', '段ボール', 'タイムカード', 'コピー機', '会議室', 'ネクタイ', '社長', '派遣さん',
] as const;

export function nicknameFor(playerId: string): string {
  const h = hashSeed(`nick/${playerId}`);
  const adj = ADJ[h % ADJ.length];
  const noun = NOUN[(h >>> 4) % NOUN.length];
  const num = String((h >>> 8) % 10000).padStart(4, '0');
  return `${adj}${noun} #${num}`;
}

/** 端末ごとのランダムな ID（個人とは結びつかない） */
export function newPlayerId(random: () => number = Math.random): string {
  const hex = Array.from({ length: 32 }, () => Math.floor(random() * 16).toString(16)).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export const PLAYER_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/;
