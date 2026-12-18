/** 秒を「1:05.3」の形にする（decimals = 小数の桁数） */
export function formatSec(sec: number, decimals = 1): string {
  const f = 10 ** decimals;
  const total = Math.round(Math.max(0, sec) * f) / f;
  const m = Math.floor(total / 60);
  const s = total - m * 60;
  const ss = s.toFixed(decimals).padStart(decimals > 0 ? 3 + decimals : 2, '0');
  return `${m}:${ss}`;
}
