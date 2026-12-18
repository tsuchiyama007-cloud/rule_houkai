/**
 * ゲームの 1 ステップ（GameManager / PlayerController / EnemyController などのロジック部分）。
 * 画面・描画・時計には依存しない純粋な TypeScript。STEP 秒ずつ進める。
 */
import { ENEMIES, OBSTACLES } from '../data/entities';
import { ABILITIES, DEFAULT_ABILITY, type AbilityId } from '../data/abilities';
import type { CharacterId } from '../data/entities';
import type { RuleId } from '../data/rules';
import type { SkinId } from '../data/skins';
import { useAbility } from './abilities';
import { createBehaviorState, observe } from './behavior/monitor';
import { ATTACK, FX_RATE, HEALTH, PLAYER, STAGE, STEP, WORLD_H, WORLD_W } from './config';
import { createRng } from './rng';
import { baseModifiers, createRuleState, finishRules, updateRules } from './rules/manager';
import { LANE_W, laneOf, maybeSpawnRow, playerRowY, poofAll, remainingDistance } from './spawner';
import type { GameInput, GameState } from './types';

const POOL = { bullets: 32, enemies: 40, obstacles: 20 } as const;

export type GameOptions = {
  /** 試験モード：この順でルールを 1 つずつ、3 秒後から出す（ブラウザの ?test=… 用） */
  forcedRules?: RuleId[];
  /** 選んだ特殊能力（§3-3） */
  ability?: AbilityId;
  /** 見た目（性能差なし） */
  character?: CharacterId;
  skin?: SkinId;
};

export function createGame(seed: number, opts: GameOptions = {}): GameState {
  const rng = createRng(seed);
  const forced = opts.forcedRules?.length ? opts.forcedRules : null;
  const ability = opts.ability ?? DEFAULT_ABILITY;
  return {
    seed,
    rng,
    tick: 0,
    elapsed: 0,
    distance: 0,
    status: 'playing',
    player: {
      x: WORLD_W / 2,
      y: PLAYER.y,
      dragTarget: null,
      hp: HEALTH.max,
      invincibleLeft: 0,
      attackCooldown: 0,
      holdTimer: 0,
      facing: 0,
      shieldLeft: 0,
      ability,
      abilityUses: ABILITIES[ability].uses,
      vetoArmed: false,
      character: opts.character ?? 'salaryman',
      skin: opts.skin ?? 'standard',
    },
    timeStopLeft: 0,
    damageTimes: [],
    behavior: createBehaviorState(),
    bullets: Array.from({ length: POOL.bullets }, () => ({ active: false, x: 0, y: 0, dir: -1 as const })),
    enemies: Array.from({ length: POOL.enemies }, () => ({
      active: false,
      kind: 'zako' as const,
      lane: 0,
      baseX: 0,
      x: 0,
      y: 0,
      dir: 1 as const,
      hp: 0,
      age: 0,
      flash: 0,
      friendly: false,
    })),
    obstacles: Array.from({ length: POOL.obstacles }, () => ({
      active: false,
      kind: 'box' as const,
      lane: 0,
      x: 0,
      y: 0,
      dir: 1 as const,
    })),
    nextRowAt: 0,
    goalY: null,
    endedAt: null,
    stats: {
      kills: 0,
      attacks: 0,
      damageTaken: 0,
      rulesSurvived: 0,
      enemiesPassed: 0,
      befriended: 0,
      maxSimultaneousRules: 0,
      reactions: [],
      abilityUses: 0,
      mirrorSec: 0,
      rulesAtEnd: 0,
      ruleStarts: {},
    },
    mods: baseModifiers(),
    fx: { enemyScale: 1, rotationDeg: 0, goalOffset: 0, gravity: 1 },
    rules: createRuleState(forced, forced ? 3 : rng.range(13, 15)),
    events: [],
  };
}

/** 中心座標と幅・高さで表した 2 つの箱が重なるか */
export function overlaps(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return Math.abs(ax - bx) * 2 < aw + bw && Math.abs(ay - by) * 2 < ah + bh;
}

const clampX = (x: number) => Math.max(PLAYER.minX, Math.min(PLAYER.maxX, x));
const approach = (cur: number, target: number, maxDelta: number) =>
  cur + Math.max(-maxDelta, Math.min(maxDelta, target - cur));

/** ルールの効果（目標値）に向けて、見た目や状態をなめらかに追いかけさせる */
function updateFx(s: GameState, dt: number) {
  const fx = s.fx;
  const m = s.mods;
  fx.enemyScale = approach(fx.enemyScale, m.enemyScale, FX_RATE.enemyScale * dt);
  fx.rotationDeg = approach(fx.rotationDeg, m.rotationDeg, FX_RATE.rotationDeg * dt);
  fx.goalOffset = m.goalEscape
    ? Math.min(FX_RATE.goalMaxOffset, fx.goalOffset + FX_RATE.goalEscape * dt)
    : Math.max(0, fx.goalOffset - FX_RATE.goalReturn * dt);

  // 重力の切り替え：盤面を片付け、自機が上下に移る間は無敵（§5-3 操作不能にしない・§10-8）
  if (m.gravity !== fx.gravity) {
    fx.gravity = m.gravity;
    poofAll(s);
    const travel = Math.abs(playerRowY(fx.gravity) - s.player.y) / PLAYER.flipSpeed;
    s.player.invincibleLeft = Math.max(s.player.invincibleLeft, travel + 0.3);
  }
}

function movePlayer(state: GameState, input: GameInput, dt: number) {
  const p = state.player;
  const m = state.mods;
  const sign = m.invertX ? -1 : 1;
  const before = p.x;
  if (input.dragActive) {
    if (p.dragTarget === null) p.dragTarget = p.x;
    p.dragTarget = clampX(p.dragTarget + sign * input.dragDx);
    p.x = approach(p.x, p.dragTarget, PLAYER.maxSpeed * m.playerSpeedMul * dt);
  } else {
    p.dragTarget = null;
    if (input.moveAxis !== 0) {
      const axis = Math.max(-1, Math.min(1, input.moveAxis));
      p.x += sign * axis * PLAYER.keySpeed * m.playerSpeedMul * dt;
    }
  }
  p.x = clampX(p.x);
  const moved = p.x - before;
  p.facing = Math.abs(moved) < 0.01 ? 0 : Math.sign(moved);
  // 重力反転の上下移動（この間も左右には動ける）
  p.y = approach(p.y, playerRowY(state.fx.gravity), PLAYER.flipSpeed * dt);
}

function fire(state: GameState): boolean {
  const b = state.bullets.find((x) => !x.active);
  if (!b) return false;
  const dir = state.fx.gravity === 1 ? -1 : 1; // 敵が来る方向へ投げる
  b.active = true;
  b.dir = dir;
  b.x = state.player.x;
  b.y = state.player.y + (dir * PLAYER.size) / 2;
  state.stats.attacks++;
  state.player.attackCooldown = ATTACK.cooldownSec;
  state.player.holdTimer = ATTACK.holdIntervalSec;
  state.events.push({ type: 'shot' });
  return true;
}

function handleAttack(state: GameState, input: GameInput, dt: number) {
  const p = state.player;
  p.attackCooldown = Math.max(0, p.attackCooldown - dt);
  p.holdTimer = Math.max(0, p.holdTimer - dt);
  if (!state.mods.attackEnabled) return;
  if (p.attackCooldown > 0) return;
  if (input.attackPressed > 0 || (input.attackHeld && p.holdTimer <= 0)) fire(state);
}

function moveBullets(state: GameState, dt: number) {
  const scale = state.fx.enemyScale;
  for (const b of state.bullets) {
    if (!b.active) continue;
    b.y += b.dir * ATTACK.bulletSpeed * dt;
    if (b.y < -ATTACK.bulletH || b.y > WORLD_H + ATTACK.bulletH) {
      b.active = false;
      continue;
    }
    for (const e of state.enemies) {
      if (!e.active || e.friendly) continue; // 味方には当たらない
      const k = ENEMIES[e.kind];
      if (!overlaps(b.x, b.y, ATTACK.bulletW, ATTACK.bulletH, e.x, e.y, k.hitW * scale, k.hitH * scale)) continue;
      b.active = false;
      e.hp -= ATTACK.damage;
      e.flash = 0.12;
      if (e.hp <= 0) {
        e.active = false;
        state.stats.kills++;
        state.events.push({ type: 'kill', x: e.x, y: e.y });
      } else {
        state.events.push({ type: 'hit', x: e.x, y: e.y });
      }
      break;
    }
    if (!b.active) continue;
    for (const o of state.obstacles) {
      if (!o.active) continue;
      const k = OBSTACLES[o.kind];
      if (!overlaps(b.x, b.y, ATTACK.bulletW, ATTACK.bulletH, o.x, o.y, k.hitW, k.hitH)) continue;
      b.active = false;
      state.events.push({ type: 'blocked', x: b.x, y: o.y - (b.dir * k.h) / 2 });
      break;
    }
  }
}

function moveHazards(state: GameState, dt: number) {
  if (state.timeStopLeft > 0) return; // 時間停止中は敵・障害物が止まる
  const mul = state.mods.speedMul;
  for (const e of state.enemies) {
    if (!e.active) continue;
    const k = ENEMIES[e.kind];
    e.age += dt;
    e.flash = Math.max(0, e.flash - dt);
    e.y += e.dir * (STAGE.scrollSpeed + k.extraSpeed) * mul * dt;
    e.x = e.baseX + (k.swayAmp ? Math.sin(e.age * k.swayHz * Math.PI * 2) * k.swayAmp : 0);
    const margin = k.h * 2;
    if (e.y > WORLD_H + margin || e.y < -margin) {
      e.active = false;
      state.stats.enemiesPassed++;
    }
  }
  for (const o of state.obstacles) {
    if (!o.active) continue;
    o.y += o.dir * STAGE.scrollSpeed * mul * dt;
    const margin = OBSTACLES[o.kind].h * 2;
    if (o.y > WORLD_H + margin || o.y < -margin) o.active = false;
  }
}

function takeDamage(state: GameState, cause: 'hit' | 'fall') {
  const p = state.player;
  p.hp = Math.max(0, p.hp - 1);
  p.invincibleLeft = HEALTH.invincibleSec;
  state.stats.damageTaken++;
  state.damageTimes.push(state.elapsed);
  if (state.damageTimes.length > 10) state.damageTimes.shift();
  state.events.push({ type: 'damage', hp: p.hp, cause });
  if (p.hp <= 0) end(state, 'gameover');
}

/** 自機が床の穴の上にいるか（列の端 6px は「ふち」としてセーフ） */
export function overHole(state: GameState): boolean {
  if (!state.mods.holesOpen) return false;
  const x = state.player.x;
  const lane = laneOf(x);
  if (!state.mods.holeLanes.includes(lane)) return false;
  const left = lane * LANE_W;
  return x - left >= 6 && left + LANE_W - x >= 6;
}

function checkPlayerHits(state: GameState) {
  const p = state.player;
  const scale = state.fx.enemyScale;
  // 味方との握手は無敵中でも有効
  for (const e of state.enemies) {
    if (!e.active || !e.friendly) continue;
    const k = ENEMIES[e.kind];
    if (!overlaps(p.x, p.y, PLAYER.hitW, PLAYER.hitH, e.x, e.y, k.hitW * scale, k.hitH * scale)) continue;
    e.active = false;
    state.stats.kills++;
    state.stats.befriended++;
    state.events.push({ type: 'befriend', x: e.x, y: e.y });
  }
  if (p.invincibleLeft > 0 || p.shieldLeft > 0) return;
  for (const e of state.enemies) {
    if (!e.active || e.friendly) continue;
    const k = ENEMIES[e.kind];
    if (!overlaps(p.x, p.y, PLAYER.hitW, PLAYER.hitH, e.x, e.y, k.hitW * scale, k.hitH * scale)) continue;
    // ぶつかった敵は吹き飛ぶ（撃破数には数えない）
    e.active = false;
    state.events.push({ type: 'blocked', x: e.x, y: e.y });
    takeDamage(state, 'hit');
    return;
  }
  for (const o of state.obstacles) {
    if (!o.active) continue;
    const k = OBSTACLES[o.kind];
    if (!overlaps(p.x, p.y, PLAYER.hitW, PLAYER.hitH, o.x, o.y, k.hitW, k.hitH)) continue;
    takeDamage(state, 'hit');
    return;
  }
  if (overHole(state)) takeDamage(state, 'fall');
}

function end(state: GameState, status: 'cleared' | 'gameover') {
  if (state.status !== 'playing') return;
  state.status = status;
  state.endedAt = state.elapsed;
  state.stats.rulesAtEnd = state.rules.active.length;
  finishRules(state, status === 'cleared');
  state.events.push({ type: status === 'cleared' ? 'clear' : 'gameover' });
}

/** STEP 秒だけ進める。終わったあと（クリア・ゲームオーバー）は何もしない */
export function step(state: GameState, input: GameInput): GameState {
  state.events = [];
  if (state.status !== 'playing') return state;
  const dt = STEP;
  state.tick++;
  state.elapsed = state.tick * dt;

  updateRules(state);
  if (input.abilityPressed > 0) useAbility(state);
  updateFx(state, dt);
  const stopped = state.timeStopLeft > 0;
  state.timeStopLeft = Math.max(0, state.timeStopLeft - dt);
  if (!stopped) state.distance += STAGE.scrollSpeed * state.mods.speedMul * dt;
  state.player.invincibleLeft = Math.max(0, state.player.invincibleLeft - dt);
  state.player.shieldLeft = Math.max(0, state.player.shieldLeft - dt);

  movePlayer(state, input, dt);
  handleAttack(state, input, dt);
  maybeSpawnRow(state);
  moveHazards(state, dt);
  moveBullets(state, dt);
  checkPlayerHits(state);
  if (state.status === 'playing') {
    observe(state, input);
    if (state.mods.invertX) state.stats.mirrorSec += dt;
  }

  const remaining = remainingDistance(state);
  const g = state.fx.gravity;
  const gy = playerRowY(g) - g * remaining;
  state.goalY = gy > -80 && gy < WORLD_H + 80 ? gy : null;
  if (remaining <= 1e-6 && state.status === 'playing') end(state, 'cleared');
  return state;
}

/** 残り時間（基本速度での目安・秒）。HUD 表示用 */
export function remainingSec(state: GameState): number {
  return Math.max(0, remainingDistance(state)) / STAGE.scrollSpeed;
}

/** ゴールまでの進み具合（0〜1） */
export function progress(state: GameState): number {
  return Math.min(1, state.distance / (STAGE.goalDistance + state.fx.goalOffset));
}
