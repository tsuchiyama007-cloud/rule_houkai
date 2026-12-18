/** 描画の共通部品（塗り・線の Paint を使い回す。毎フレーム作らない） */
import { PaintStyle, Skia, type SkCanvas, type SkPaint } from '@shopify/react-native-skia';

const paints = new Map<string, SkPaint>();
export function fill(color: string, alpha = 1): SkPaint {
  const a = Math.round(alpha * 50) / 50;
  const key = `${color}|${a}`;
  let p = paints.get(key);
  if (!p) {
    p = Skia.Paint();
    p.setColor(Skia.Color(color));
    p.setAlphaf(a);
    p.setAntiAlias(true);
    paints.set(key, p);
  }
  return p;
}
export function stroke(color: string, width: number, alpha = 1): SkPaint {
  const a = Math.round(alpha * 50) / 50;
  const w = Math.round(width * 4) / 4;
  const key = `s|${color}|${w}|${a}`;
  let p = paints.get(key);
  if (!p) {
    p = Skia.Paint();
    p.setColor(Skia.Color(color));
    p.setAlphaf(a);
    p.setAntiAlias(true);
    p.setStyle(PaintStyle.Stroke);
    p.setStrokeWidth(w);
    paints.set(key, p);
  }
  return p;
}


export const rect = (c: SkCanvas, x: number, y: number, w: number, h: number, p: SkPaint) =>
  c.drawRect(Skia.XYWHRect(x, y, w, h), p);
export const rrect = (c: SkCanvas, x: number, y: number, w: number, h: number, r: number, p: SkPaint) =>
  c.drawRRect(Skia.RRectXY(Skia.XYWHRect(x, y, w, h), r, r), p);

