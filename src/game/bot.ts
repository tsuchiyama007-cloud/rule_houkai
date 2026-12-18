/**
 * 難易度の検証用ボット（ゲーム本体では使わない。__tests__/balance.test.ts から使う）。
 * 腕前ごとに「見る先の長さ」「判断の間隔」「左右反転に気づく遅さ」「撃つ確率」を変え、
 * 安全な列へ移動しながら、前の敵を撃つ。人間の平均的な遊び方のおおまかな目安として使う。
 */
import { ENEMIES } from '../data/entities';
import { PLAYER, STAGE } from './config';
import { createRng } from './rng';
import { LANE_W, hazardSpeed, laneCenter, laneOf } from './spawner';
import { NO_INPUT, type GameInput, type GameState } from './types';

export type Skill = 'novice' | 'average' | 'expert';

const PROFILE: Record<Skill, { horizon: number; thinkEvery: number; mirrorDelay: number; shootProb: number; useAbilityAt: number }> = {
  novice: { horizon: 0.6, thinkEvery: 14, mirrorDelay: 1.5, shootProb: 0.25, useAbilityAt: 1 },
  average: { horizon: 0.95, thinkEvery: 9, mirrorDelay: 0.7, shootProb: 0.5, useAbilityAt: 1 },
  expert: { horizon: 1.4, thinkEvery: 5, mirrorDelay: 0.15, shootProb: 0.8, useAbilityAt: 2 },
};

export class Bot {
  private p: (typeof PROFILE)[Skill];
  private target = 2;
  private mirrorSince = -1;
  private rng;
  private shotsToggle = false;

  constructor(
    public skill: Skill,
    seed: number,
  ) {
    this.p = PROFILE[skill];
    this.rng = createRng(seed ^ 0x5eed);
  }

  private danger(s: GameState, lane: number): number {
    let d = 0;
    const py = s.player.y;
    for (const e of s.enemies) {
      if (!e.active || e.friendly) continue;
      const k = ENEMIES[e.kind];
      const reach = ((k.hitW * s.fx.enemyScale) / 2 + PLAYER.hitW / 2) / LANE_W;
      if (Math.abs(e.x / LANE_W - (lane + 0.5)) > reach + 0.5) continue;
      const t = ((py - e.y) * e.dir) / hazardSpeed(s, k.extraSpeed);
      if (t > -0.25 && t < this.p.horizon) d += 1 / Math.max(0.15, t + 0.3);
    }
    for (const o of s.obstacles) {
      if (!o.active || o.lane !== lane) continue;
      const t = ((py - o.y) * o.dir) / hazardSpeed(s, 0);
      if (t > -0.25 && t < this.p.horizon) d += 1 / Math.max(0.15, t + 0.3);
    }
    const holes = [...s.mods.holeLanes, ...(s.rules.pending?.params.lanes ?? [])];
    if (holes.includes(lane)) d += 50;
    return d;
  }

  next(s: GameState): GameInput {
    const input: GameInput = { ...NO_INPUT };
    if (s.tick % this.p.thinkEvery === 0) {
      const cur = laneOf(s.player.x);
      let best = cur;
      let bestScore = Infinity;
      for (let l = 0; l < STAGE.lanes; l++) {
        const score = this.danger(s, l) + Math.abs(l - cur) * 0.4 + Math.abs(l - 2) * 0.05;
        if (score < bestScore) {
          bestScore = score;
          best = l;
        }
      }
      this.target = best;
    }
    // 左右反転：気づくまでは、ふだんどおりに動かしてしまう
    if (s.mods.invertX) {
      if (this.mirrorSince < 0) this.mirrorSince = s.elapsed;
    } else this.mirrorSince = -1;
    const aware = this.mirrorSince >= 0 && s.elapsed - this.mirrorSince >= this.p.mirrorDelay;
    const dx = laneCenter(this.target) - s.player.x;
    const want = Math.abs(dx) > 4 ? Math.sign(dx) : 0;
    // ゲーム側が向きを逆にするので、気づいていれば逆に入力する
    input.moveAxis = aware ? -want : want;

    // 前（自分の列）に敵がいれば撃つ
    const lane = laneOf(s.player.x);
    const ahead = s.enemies.some((e) => e.active && !e.friendly && e.lane === lane && (s.player.y - e.y) * e.dir > 0);
    this.shotsToggle = !this.shotsToggle;
    if (ahead && this.shotsToggle && this.rng.next() < this.p.shootProb) input.attackPressed = 1;

    // HP が減ったら特殊能力
    if (s.player.hp <= this.p.useAbilityAt && s.player.abilityUses > 0 && s.rules.active.length > 0) input.abilityPressed = 1;
    return input;
  }
}
