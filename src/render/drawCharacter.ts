/**
 * キャラクターの描画（§11-2。性能差なし・見た目のみ）。図形で描いた仮素材（SPEC_NOTES N-12）。
 * (x, y) を中心に、幅 w・高さ h に収まるように描く。back = 後ろ姿（ふだんの自機）、flip = 上下逆さま（重力反転）。
 * スキンは主な色（main）・差し色（accent）・光るふち（glow）を置き換える。
 */
import type { SkCanvas } from '@shopify/react-native-skia';
import { Skia } from '@shopify/react-native-skia';
import type { CharacterId } from '../data/entities';
import { SKINS, type SkinId } from '../data/skins';
import { fill, rect, rrect, stroke } from './paint';

export type DrawOpts = { back?: boolean; flip?: boolean; tilt?: number; alpha?: number };

const INK = '#1B1B3A';
const SKIN_TONE = '#FFD9B5';

const BASE: Record<CharacterId, { main: string; accent: string }> = {
  salaryman: { main: '#2F4B8A', accent: '#EE4266' },
  baby: { main: '#FFB5C8', accent: '#FFFFFF' },
  chicken: { main: '#FFFFFF', accent: '#E63946' },
  toilet: { main: '#F1F4F8', accent: '#8EC5FF' },
};

function salaryman(c: SkCanvas, w: number, h: number, main: string, accent: string, back: boolean, a: number) {
  const head = w * 0.3;
  rrect(c, -w / 2, -h / 2 + head * 1.4, w, h - head * 1.4, w * 0.22, fill(main, a));
  if (!back) {
    rect(c, -w * 0.12, -h / 2 + head * 1.45, w * 0.24, h * 0.3, fill('#FFFFFF', a));
    rect(c, -w * 0.05, -h / 2 + head * 1.5, w * 0.1, h * 0.28, fill(accent, a));
  }
  c.drawCircle(0, -h / 2 + head, head, fill(SKIN_TONE, a));
  if (back) c.drawCircle(0, -h / 2 + head * 0.9, head * 0.95, fill(INK, a));
  else rrect(c, -head, -h / 2, head * 2, head * 0.8, head * 0.4, fill(INK, a));
}

function baby(c: SkCanvas, w: number, h: number, main: string, accent: string, back: boolean, a: number) {
  // 頭が大きい。ロンパースとおむつ
  const head = w * 0.42;
  rrect(c, -w * 0.4, -h / 2 + head * 1.5, w * 0.8, h - head * 1.5, w * 0.3, fill(main, a));
  rect(c, -w * 0.4, h / 2 - h * 0.18, w * 0.8, h * 0.12, fill(accent, a));
  c.drawCircle(0, -h / 2 + head, head, fill(SKIN_TONE, a));
  if (back) {
    // つむじの毛
    c.drawCircle(0, -h / 2 + head * 0.5, head * 0.18, stroke(INK, 2, a));
  } else {
    c.drawCircle(-head * 0.35, -h / 2 + head, head * 0.1, fill(INK, a));
    c.drawCircle(head * 0.35, -h / 2 + head, head * 0.1, fill(INK, a));
    c.drawCircle(0, -h / 2 + head * 1.45, head * 0.18, fill(accent === '#FFFFFF' ? '#8EC5FF' : accent, a));
  }
}

function chicken(c: SkCanvas, w: number, h: number, main: string, accent: string, back: boolean, a: number) {
  // 足
  c.drawLine(-w * 0.15, h * 0.3, -w * 0.15, h / 2, stroke('#F4A300', 3, a));
  c.drawLine(w * 0.15, h * 0.3, w * 0.15, h / 2, stroke('#F4A300', 3, a));
  // 体と羽
  c.drawOval(Skia.XYWHRect(-w / 2, -h * 0.2, w, h * 0.6), fill(main, a));
  c.drawOval(Skia.XYWHRect(-w * 0.62, -h * 0.05, w * 0.3, h * 0.3), fill(main, a));
  c.drawOval(Skia.XYWHRect(w * 0.32, -h * 0.05, w * 0.3, h * 0.3), fill(main, a));
  c.drawOval(Skia.XYWHRect(-w / 2, -h * 0.2, w, h * 0.6), stroke(INK, 1.5, a * 0.5));
  // 頭・とさか
  const head = w * 0.28;
  const hy = -h / 2 + head * 1.3;
  c.drawCircle(0, hy, head, fill(main, a));
  c.drawCircle(-head * 0.4, hy - head * 0.95, head * 0.3, fill(accent, a));
  c.drawCircle(0, hy - head * 1.05, head * 0.33, fill(accent, a));
  c.drawCircle(head * 0.4, hy - head * 0.95, head * 0.3, fill(accent, a));
  if (!back) {
    c.drawCircle(-head * 0.35, hy - head * 0.1, head * 0.12, fill(INK, a));
    c.drawCircle(head * 0.35, hy - head * 0.1, head * 0.12, fill(INK, a));
    rrect(c, -head * 0.25, hy + head * 0.1, head * 0.5, head * 0.35, 2, fill('#F4A300', a));
  }
}

function toilet(c: SkCanvas, w: number, h: number, main: string, accent: string, back: boolean, a: number) {
  // タンク（上）・便器（下）・ふた
  rrect(c, -w * 0.42, -h / 2, w * 0.84, h * 0.36, 5, fill(main, a));
  rrect(c, -w * 0.42, -h / 2, w * 0.84, h * 0.36, 5, stroke(INK, 1.5, a * 0.6));
  rect(c, -w * 0.12, -h / 2 - 4, w * 0.24, 5, fill('#B8C0CC', a));
  rrect(c, -w * 0.5, -h * 0.12, w, h * 0.34, w * 0.3, fill(main, a));
  rrect(c, -w * 0.5, -h * 0.12, w, h * 0.34, w * 0.3, stroke(INK, 1.5, a * 0.6));
  rrect(c, -w * 0.28, h * 0.18, w * 0.56, h * 0.32, 6, fill(main, a));
  if (!back) {
    c.drawOval(Skia.XYWHRect(-w * 0.38, -h * 0.08, w * 0.76, h * 0.24), fill(accent, a));
    c.drawCircle(-w * 0.15, -h * 0.36, w * 0.07, fill(INK, a));
    c.drawCircle(w * 0.15, -h * 0.36, w * 0.07, fill(INK, a));
  } else {
    rect(c, -w * 0.3, -h * 0.4, w * 0.6, 3, fill(accent, a));
  }
}

const DRAW = { salaryman, baby, chicken, toilet };

export function drawCharacter(
  c: SkCanvas,
  id: CharacterId,
  skinId: SkinId,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: DrawOpts = {},
) {
  const skin = SKINS[skinId];
  const base = BASE[id];
  const a = opts.alpha ?? 1;
  c.save();
  c.translate(x, y);
  if (opts.flip) c.rotate(180, 0, 0);
  if (opts.tilt) c.rotate(opts.tilt, 0, 0);
  if (skin.glow) {
    c.drawOval(Skia.XYWHRect(-w * 0.75, -h * 0.65, w * 1.5, h * 1.3), fill(skin.glow, 0.25 * a));
  }
  DRAW[id](c, w, h, skin.main ?? base.main, skin.accent ?? base.accent, !!opts.back, a);
  c.restore();
}
