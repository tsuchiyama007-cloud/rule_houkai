/**
 * ゲーム画面の描画（Skia のキャンバスに直接描く）。ロジックの状態を読むだけで、変更はしない。
 * 画像素材はまだ無いので、図形で描いた仮素材（SPEC_NOTES N-12）。
 */
import { Skia, type SkCanvas, type SkPath } from '@shopify/react-native-skia';
import { drawCharacter } from './drawCharacter';
import { fill, rect, rrect, stroke } from './paint';
import { ENEMIES, OBSTACLES } from '../data/entities';
import { RULES } from '../data/rules';
import { ATTACK, PLAYER, WORLD_H, WORLD_W } from '../game/config';
import { FLOOR_CRUMBLE_SEC } from '../game/rules/effects';
import { LANE_W } from '../game/spawner';
import type { Enemy, GameState } from '../game/types';

export type Effect = { kind: 'pop' | 'spark' | 'crash' | 'poof' | 'heart'; x: number; y: number; age: number };
export const EFFECT_LIFE = { pop: 0.35, spark: 0.18, crash: 0.4, poof: 0.45, heart: 0.6 } as const;

let arrowPath: SkPath | null = null;
let heartPath: SkPath | null = null;
const arrow = () => (arrowPath ??= Skia.Path.MakeFromSVGString('M -9 -6 L 9 -6 L 0 6 Z')!);
const heart = () =>
  (heartPath ??= Skia.Path.MakeFromSVGString('M 0 4 C -9 -3 -6 -10 0 -5 C 6 -10 9 -3 0 4 Z')!);

export const COLORS = {
  floor: '#F4E9D8',
  floorLine: '#E2D3BC',
  lane: '#E9DCC6',
  ink: '#1B1B3A',
  skin: '#FFD9B5',
  suit: '#2F4B8A',
  tie: '#EE4266',
  zako: '#7A7F8C',
  bucho: '#8A5A2B',
  friend: '#3BAA6E',
  box: '#C8964F',
  boxDark: '#9C6E33',
  card: '#FFFFFF',
  goal: '#FFD23F',
  pit: '#2B1E3A',
};

function drawFloor(c: SkCanvas, s: GameState) {
  rect(c, 0, 0, WORLD_W, WORLD_H, fill(COLORS.floor));
  for (let i = 1; i < 5; i++) rect(c, LANE_W * i - 1, 0, 2, WORLD_H, fill(COLORS.lane));
  const tile = 64;
  const off = (((s.distance * s.fx.gravity) % tile) + tile) % tile;
  for (let y = off - tile; y < WORLD_H; y += tile) rect(c, 0, y, WORLD_W, 3, fill(COLORS.floorLine));
}

/** 床消失：予告中は光る、ヒビ、穴 */
function drawHoles(c: SkCanvas, s: GameState) {
  const p = s.rules.pending;
  if (p?.params.lanes) {
    const blink = Math.floor(s.elapsed * 6) % 2 === 0;
    for (const l of p.params.lanes) {
      rect(c, l * LANE_W + 2, 0, LANE_W - 4, WORLD_H, fill(COLORS.goal, blink ? 0.45 : 0.2));
      rect(c, l * LANE_W + 2, 0, LANE_W - 4, WORLD_H, stroke(COLORS.tie, 3, 0.8));
    }
  }
  const floor = s.rules.active.find((r) => r.id === 'floor');
  if (!floor) return;
  const t = s.elapsed - floor.startedAt;
  for (const l of floor.params.lanes ?? []) {
    const x = l * LANE_W;
    if (t < FLOOR_CRUMBLE_SEC) {
      // ヒビ
      const k = t / FLOOR_CRUMBLE_SEC;
      rect(c, x + 2, 0, LANE_W - 4, WORLD_H, fill(COLORS.pit, 0.15 + 0.3 * k));
      for (let y = 20; y < WORLD_H; y += 70) {
        c.drawLine(x + 12, y, x + 36, y + 22, stroke(COLORS.ink, 2));
        c.drawLine(x + 36, y + 22, x + 28, y + 44, stroke(COLORS.ink, 2));
        c.drawLine(x + 36, y + 22, x + 60, y + 30, stroke(COLORS.ink, 2));
      }
    } else {
      rect(c, x + 4, 0, LANE_W - 8, WORLD_H, fill(COLORS.pit));
      rect(c, x + 4, 0, 4, WORLD_H, fill('#000000', 0.4));
      const off = (s.elapsed * 140) % 40;
      for (let y = off - 40; y < WORLD_H; y += 40) rect(c, x + 16, y, LANE_W - 32, 2, fill('#5B4A6E'));
    }
  }
}

function drawPerson(
  c: SkCanvas,
  x: number,
  y: number,
  w: number,
  h: number,
  suit: string,
  opts: { tie?: boolean; bald?: boolean; glasses?: boolean; back?: boolean; flash?: boolean; tilt?: number; flip?: boolean; alpha?: number },
) {
  const a = opts.alpha ?? 1;
  c.save();
  c.translate(x, y);
  if (opts.flip) c.rotate(180, 0, 0);
  if (opts.tilt) c.rotate(opts.tilt, 0, 0);
  const head = w * 0.3;
  rrect(c, -w / 2, -h / 2 + head * 1.4, w, h - head * 1.4, w * 0.22, fill(suit, a));
  if (!opts.back) {
    rect(c, -w * 0.12, -h / 2 + head * 1.45, w * 0.24, h * 0.3, fill('#FFFFFF', a));
    if (opts.tie) rect(c, -w * 0.05, -h / 2 + head * 1.5, w * 0.1, h * 0.28, fill(COLORS.tie, a));
  }
  c.drawCircle(0, -h / 2 + head, head, fill(COLORS.skin, a));
  if (opts.back) c.drawCircle(0, -h / 2 + head * 0.9, head * 0.95, fill(COLORS.ink, a));
  else if (!opts.bald) rrect(c, -head, -h / 2, head * 2, head * 0.8, head * 0.4, fill(COLORS.ink, a));
  else rect(c, -head, -h / 2 + head * 0.9, head * 0.3, head * 0.5, fill(COLORS.ink, a));
  if (opts.glasses) {
    c.drawCircle(-head * 0.4, -h / 2 + head * 1.05, head * 0.28, stroke(COLORS.ink, 2, a));
    c.drawCircle(head * 0.4, -h / 2 + head * 1.05, head * 0.28, stroke(COLORS.ink, 2, a));
  }
  if (opts.flash) rrect(c, -w / 2, -h / 2, w, h, w * 0.3, fill('#FFFFFF', 0.75));
  c.restore();
}

function drawEnemy(c: SkCanvas, e: Enemy, scale: number) {
  const k = ENEMIES[e.kind];
  const w = k.w * scale;
  const h = k.h * scale;
  const flip = e.dir === -1;
  if (e.friendly) {
    drawPerson(c, e.x, e.y, w, h, COLORS.friend, { tie: true, flip });
    // 天使の輪とハート
    const hy = e.y - (flip ? -1 : 1) * (h / 2 + 4);
    c.drawOval(Skia.XYWHRect(e.x - w * 0.3, hy - 4, w * 0.6, 8), stroke(COLORS.goal, 3));
    c.save();
    c.translate(e.x + w * 0.45, e.y - h * 0.3);
    c.drawPath(heart(), fill(COLORS.tie));
    c.restore();
    return;
  }
  if (e.kind === 'bucho') {
    drawPerson(c, e.x, e.y, w, h, COLORS.bucho, { tie: true, bald: true, glasses: true, flash: e.flash > 0, flip });
    const dy = flip ? h / 2 + 6 : -h / 2 - 6;
    for (let i = 0; i < e.hp; i++) c.drawCircle(e.x - 8 + i * 8, e.y + dy, 3, fill(COLORS.tie));
  } else {
    drawPerson(c, e.x, e.y, w, h, COLORS.zako, { tie: true, flash: e.flash > 0, flip });
  }
}

function drawBox(c: SkCanvas, x: number, y: number) {
  const k = OBSTACLES.box;
  rrect(c, x - k.w / 2, y - k.h / 2, k.w, k.h, 4, fill(COLORS.box));
  rect(c, x - k.w / 2, y - 4, k.w, 8, fill(COLORS.boxDark));
  rrect(c, x - k.w / 2, y - k.h / 2, k.w, k.h, 4, stroke(COLORS.ink, 2));
  c.drawLine(x - 8, y - 16, x + 8, y - 6, stroke(COLORS.ink, 3));
  c.drawLine(x + 8, y - 16, x - 8, y - 6, stroke(COLORS.ink, 3));
}

function drawGoal(c: SkCanvas, y: number, g: 1 | -1, escaping: boolean, t: number) {
  const h = 26;
  const sq = 18;
  const wobble = escaping ? Math.sin(t * 20) * 6 : 0;
  c.save();
  c.translate(wobble, 0);
  for (let i = 0; i * sq < WORLD_W; i++) {
    for (let j = 0; j < 2; j++) {
      const black = (i + j) % 2 === 0;
      rect(c, i * sq, y - h / 2 + j * (h / 2), sq, h / 2, fill(black ? COLORS.ink : '#FFFFFF'));
    }
  }
  const postTop = g === 1 ? y - 60 : y;
  rect(c, 6, postTop, 8, 60, fill(COLORS.ink));
  rect(c, WORLD_W - 14, postTop, 8, 60, fill(COLORS.ink));
  rect(c, 14, g === 1 ? y - 60 : y + 38, WORLD_W - 28, 22, fill(COLORS.goal));
  if (escaping) {
    // 逃げる足
    for (const fx of [WORLD_W * 0.3, WORLD_W * 0.7]) {
      const ph = Math.sin(t * 18 + fx) * 8;
      c.drawLine(fx, y + (h / 2) * g, fx + ph, y + (h / 2 + 16) * g, stroke(COLORS.ink, 4));
    }
  }
  c.restore();
}

function drawEffects(c: SkCanvas, effects: Effect[]) {
  for (const f of effects) {
    const t = f.age / EFFECT_LIFE[f.kind];
    const a = Math.max(0, 1 - t);
    if (f.kind === 'pop') {
      const r = 10 + t * 34;
      c.drawCircle(f.x, f.y, r, stroke(COLORS.goal, 6 * a + 1, a));
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        c.drawCircle(f.x + Math.cos(ang) * r * 1.2, f.y + Math.sin(ang) * r * 1.2, 4 * a + 1, fill(COLORS.tie, a));
      }
    } else if (f.kind === 'poof') {
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 + 0.3;
        const r = 6 + t * 26;
        c.drawCircle(f.x + Math.cos(ang) * r, f.y + Math.sin(ang) * r, 10 * a + 2, fill('#FFFFFF', a * 0.9));
      }
    } else if (f.kind === 'heart') {
      c.save();
      c.translate(f.x, f.y - t * 40);
      c.scale(1.5 + t, 1.5 + t);
      c.drawPath(heart(), fill(COLORS.tie, a));
      c.restore();
    } else if (f.kind === 'crash') {
      c.drawCircle(f.x, f.y, 14 + t * 40, fill('#FFFFFF', a * 0.8));
    } else {
      c.drawCircle(f.x, f.y, 4 + t * 10, fill('#FFFFFF', a));
    }
  }
}

/** 発動中のルールの雰囲気づけ（画面の縁・スピード線） */
function drawRuleAmbience(c: SkCanvas, s: GameState) {
  const ids = s.rules.active.map((r) => r.id);
  if (ids.includes('turbo')) {
    const off = (s.distance * 3) % 90;
    for (let i = 0; i < 9; i++) {
      const x = ((i * 41) % WORLD_W) + 10;
      const y = ((off + i * 67) % (WORLD_H + 90)) - 90;
      rect(c, x, y, 2, 70, fill('#FFFFFF', 0.7));
    }
  }
  // 発動中ルールの色で画面の縁を光らせる
  ids.forEach((id, i) => {
    const w = 6;
    const inset = i * w;
    const p = fill(RULES[id].color, 0.75);
    rect(c, inset, 0, w, WORLD_H, p);
    rect(c, WORLD_W - inset - w, 0, w, WORLD_H, p);
  });
}

function drawPlayer(c: SkCanvas, s: GameState) {
  const p = s.player;
  const flip = s.fx.gravity === -1;
  if (s.mods.clones) {
    // 分身：左右にうろうろする（見た目だけ）
    for (let i = 0; i < 2; i++) {
      const phase = s.elapsed * 2.2 + i * Math.PI;
      const cx = Math.max(PLAYER.minX, Math.min(PLAYER.maxX, p.x + (i === 0 ? -1 : 1) * (70 + 40 * Math.sin(phase))));
      drawCharacter(c, p.character, p.skin, cx, p.y, PLAYER.size * 0.8, PLAYER.size, { back: !flip, flip, alpha: 0.75 });
    }
  }
  if (p.shieldLeft > 0) {
    // 無敵社員証：金色のオーラ
    const r = 30 + Math.sin(s.elapsed * 12) * 3;
    c.drawCircle(p.x, p.y, r, fill(COLORS.goal, 0.35));
    c.drawCircle(p.x, p.y, r, stroke(COLORS.goal, 3));
  }
  const blink = p.invincibleLeft > 0 && p.shieldLeft <= 0 && Math.floor(p.invincibleLeft * 12) % 2 === 0;
  if (!blink || s.status !== 'playing') {
    c.drawOval(Skia.XYWHRect(p.x - 18, p.y + (flip ? -24 : 14), 36, 10), fill(COLORS.ink, 0.15));
    drawCharacter(c, p.character, p.skin, p.x, p.y, PLAYER.size * 0.8, PLAYER.size, {
      back: !flip,
      flip,
      tilt: p.facing * 8,
    });
  }
  if (s.mods.clones) {
    c.save();
    const bob = Math.sin(s.elapsed * 8) * 3;
    c.translate(p.x, p.y + (flip ? 1 : -1) * (PLAYER.size / 2 + 14 + bob));
    if (flip) c.rotate(180, 0, 0);
    c.drawPath(arrow(), fill(COLORS.tie));
    c.restore();
  }
}

export function drawGame(c: SkCanvas, s: GameState, effects: Effect[]) {
  drawFloor(c, s);
  drawHoles(c, s);
  if (s.goalY !== null) drawGoal(c, s.goalY, s.fx.gravity, s.mods.goalEscape, s.elapsed);
  for (const o of s.obstacles) if (o.active) drawBox(c, o.x, o.y);
  for (const e of s.enemies) if (e.active) drawEnemy(c, e, s.fx.enemyScale);
  for (const b of s.bullets) {
    if (!b.active) continue;
    rrect(c, b.x - ATTACK.bulletW / 2, b.y - ATTACK.bulletH / 2, ATTACK.bulletW, ATTACK.bulletH, 2, fill(COLORS.card));
    rrect(c, b.x - ATTACK.bulletW / 2, b.y - ATTACK.bulletH / 2, ATTACK.bulletW, ATTACK.bulletH, 2, stroke(COLORS.suit, 1.5));
  }
  if (s.timeStopLeft > 0) {
    // 時間停止：画面全体を青白く
    rect(c, 0, 0, WORLD_W, WORLD_H, fill('#4EA8DE', 0.22));
    for (let y = 0; y < WORLD_H; y += 8) rect(c, 0, y, WORLD_W, 1, fill('#FFFFFF', 0.12));
  }
  drawPlayer(c, s);
  drawEffects(c, effects);
  drawRuleAmbience(c, s);
}

/** 画面回転のとき、四隅が欠けないよう少し縮める倍率 */
export function rotationFitScale(deg: number): number {
  const r = (Math.abs(deg) * Math.PI) / 180;
  if (r === 0) return 1;
  // 回した長方形が元の枠に収まる倍率（縦長 360×640）
  const w = WORLD_W;
  const h = WORLD_H;
  return Math.min(w / (w * Math.cos(r) + h * Math.sin(r)), h / (w * Math.sin(r) + h * Math.cos(r))) * 1.12;
}

