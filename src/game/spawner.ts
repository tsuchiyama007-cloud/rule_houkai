/**
 * 敵・障害物の出現（StageGenerator 相当）。
 * 安全装置（§10-5 回避不能な配置の禁止）：
 *   どの瞬間も、自機の行に同時に届く物と床の穴が占める列は合わせて最大 3 列（5 列中 2 列以上は必ず空く）。
 *   速さの違う物が途中で追いついて「壁」になるのを防ぐため、
 *   置く前に「自機の行に届く時刻」を計算し、近い時刻に届く物の列と合わせて数える。
 * 重力反転中は、下から上へ流れる（dir = -1）。
 */
import { ENEMIES, OBSTACLES, type EnemyKindId } from '../data/entities';
import { PLAYER, STAGE, WORLD_H, WORLD_W, difficultyAt } from './config';
import { tuneDifficulty } from './difficulty';
import type { GameState, Gravity } from './types';

export const LANE_W = WORLD_W / STAGE.lanes;
/** 出現位置（画面の外） */
export const SPAWN_MARGIN = 60;
/** この秒数以内に同じ行へ届く物は「同時」とみなす */
export const ARRIVAL_WINDOW = 0.7;

export function laneCenter(lane: number): number {
  return LANE_W * (lane + 0.5);
}

export function laneOf(x: number): number {
  return Math.max(0, Math.min(STAGE.lanes - 1, Math.floor(x / LANE_W)));
}

/** 重力に応じた自機の行（y） */
export function playerRowY(g: Gravity): number {
  return g === 1 ? PLAYER.y : PLAYER.yTop;
}

export function spawnY(g: Gravity): number {
  return g === 1 ? -SPAWN_MARGIN : WORLD_H + SPAWN_MARGIN;
}

/** 行と行の間隔（秒）。難易度 1 で約 1.7 秒、8 で約 0.95 秒 */
export function rowInterval(difficulty: number): number {
  const t = (Math.min(8, Math.max(1, difficulty)) - 1) / 7;
  return 1.7 + (0.95 - 1.7) * t;
}

/** 物の進む速さ（超高速の倍率は、床・敵の両方に同じだけ掛ける＝追いつき方が変わらない） */
export function hazardSpeed(state: GameState, extra: number): number {
  return (STAGE.scrollSpeed + extra) * state.mods.speedMul;
}

/** 物が自機の行に届くまでの秒数（通り過ぎていれば負） */
function arrivalIn(state: GameState, y: number, dir: Gravity, speed: number): number {
  return ((playerRowY(state.fx.gravity) - y) * dir) / speed;
}

function enemyArrival(state: GameState, e: GameState['enemies'][number]) {
  return arrivalIn(state, e.y, e.dir, hazardSpeed(state, ENEMIES[e.kind].extraSpeed));
}
function obstacleArrival(state: GameState, o: GameState['obstacles'][number]) {
  return arrivalIn(state, o.y, o.dir, hazardSpeed(state, 0));
}

/** 床消失の予告中・発動中に穴になる列 */
export function blockedLanes(state: GameState): number[] {
  const lanes = new Set<number>(state.mods.holeLanes);
  const p = state.rules.pending;
  if (p?.params.lanes) for (const l of p.params.lanes) lanes.add(l);
  return [...lanes];
}

/** 自機の行に、時刻 t（今からの秒数）前後で届く物が使っている列（穴の列も含む） */
export function lanesArrivingAround(state: GameState, t: number): Set<number> {
  const lanes = new Set<number>(blockedLanes(state));
  for (const e of state.enemies) {
    if (!e.active) continue;
    const a = enemyArrival(state, e);
    if (a > -0.5 && Math.abs(a - t) < ARRIVAL_WINDOW) lanes.add(e.lane);
  }
  for (const o of state.obstacles) {
    if (!o.active) continue;
    const a = obstacleArrival(state, o);
    if (a > -0.5 && Math.abs(a - t) < ARRIVAL_WINDOW) lanes.add(o.lane);
  }
  return lanes;
}

function shuffledLanes(state: GameState): number[] {
  const lanes = Array.from({ length: STAGE.lanes }, (_, i) => i);
  for (let i = lanes.length - 1; i > 0; i--) {
    const j = state.rng.int(i + 1);
    [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
  }
  return lanes;
}

type Pick = { type: 'enemy'; kind: EnemyKindId } | { type: 'obstacle' };

function pickThing(state: GameState, difficulty: number): Pick {
  const r = state.rng.next();
  if (state.mods.zakoOnly) return { type: 'enemy', kind: 'zako' };
  const boxChance = state.elapsed < 10 ? 0 : 0.22;
  const buchoChance = Math.min(0.35, (difficulty - 1) * 0.06);
  if (r < boxChance) return { type: 'obstacle' };
  if (r < boxChance + buchoChance) return { type: 'enemy', kind: 'bucho' };
  return { type: 'enemy', kind: 'zako' };
}

function rowCount(state: GameState, difficulty: number): number {
  const max = difficulty <= 2 ? 1 : difficulty <= 5 ? 2 : STAGE.maxFilledLanes;
  return 1 + state.rng.int(max);
}

/** ゴールまでの残り距離（ゴール逃亡の分を含む） */
export function remainingDistance(state: GameState): number {
  return STAGE.goalDistance + state.fx.goalOffset - state.distance;
}

/** ゴール区間に入ったか（ここから先は出現させない） */
export function inGoalSection(state: GameState): boolean {
  return remainingDistance(state) / (STAGE.scrollSpeed * state.mods.speedMul) <= STAGE.goalQuietSec;
}

/** 自機が重力反転の移動中か（この間は出現させない） */
export function playerInTransit(state: GameState): boolean {
  return Math.abs(state.player.y - playerRowY(state.fx.gravity)) > 0.5;
}

/** 必要なら 1 行ぶん出す。出したら true */
export function maybeSpawnRow(state: GameState): boolean {
  if (
    state.elapsed < STAGE.safeStartSec ||
    state.elapsed < state.nextRowAt ||
    inGoalSection(state) ||
    playerInTransit(state) ||
    state.timeStopLeft > 0
  ) {
    return false;
  }
  const difficulty = difficultyAt(state.elapsed);
  const tune = tuneDifficulty(state);
  state.nextRowAt =
    state.elapsed +
    ((rowInterval(difficulty) + state.rng.range(-0.15, 0.15)) * tune.spawnIntervalMul) /
      (state.mods.speedMul * state.mods.spawnRateMul);

  const want = rowCount(state, difficulty);
  const g = state.fx.gravity;
  let placed = 0;
  for (const lane of shuffledLanes(state)) {
    if (placed >= want) break;
    const pick = pickThing(state, difficulty);
    const extra = pick.type === 'enemy' ? ENEMIES[pick.kind].extraSpeed : 0;
    const arrive = arrivalIn(state, spawnY(g), g, hazardSpeed(state, extra));
    const busy = lanesArrivingAround(state, arrive);
    if (busy.has(lane)) continue;
    if (busy.size + 1 > STAGE.maxFilledLanes) continue;
    if (pick.type === 'enemy') {
      if (spawnEnemy(state, pick.kind, lane)) placed++;
    } else if (spawnObstacle(state, lane)) {
      placed++;
    }
  }
  return placed > 0;
}

export function spawnEnemy(state: GameState, kind: EnemyKindId, lane: number): boolean {
  const e = state.enemies.find((x) => !x.active);
  if (!e) return false;
  const x = laneCenter(lane);
  e.active = true;
  e.kind = kind;
  e.lane = lane;
  e.baseX = x;
  e.x = x;
  e.dir = state.fx.gravity;
  e.y = spawnY(e.dir);
  e.hp = ENEMIES[kind].hp;
  e.age = 0;
  e.flash = 0;
  e.friendly = kind === 'zako' && state.mods.friendlyRate > 0 && state.rng.next() < state.mods.friendlyRate;
  return true;
}

export function spawnObstacle(state: GameState, lane: number): boolean {
  const o = state.obstacles.find((x) => !x.active);
  if (!o) return false;
  o.active = true;
  o.kind = 'box';
  o.lane = lane;
  o.x = laneCenter(lane);
  o.dir = state.fx.gravity;
  o.y = spawnY(o.dir) + o.dir * ((OBSTACLES.box.h - ENEMIES.zako.h) / 2);
  return true;
}

/** 画面上の敵・障害物・弾をすべて「ポンッ」と消す（重力反転・床消失の切り替え時） */
export function poofAll(state: GameState) {
  for (const e of state.enemies) {
    if (!e.active) continue;
    e.active = false;
    state.events.push({ type: 'poof', x: e.x, y: e.y });
  }
  for (const o of state.obstacles) {
    if (!o.active) continue;
    o.active = false;
    state.events.push({ type: 'poof', x: o.x, y: o.y });
  }
  for (const b of state.bullets) b.active = false;
}

/** 自機に withinSec 秒以内に届く敵・障害物を消す（ルール変更直後の即死を防ぐ。§10-2） */
export function clearNearPlayer(state: GameState, withinSec: number) {
  for (const e of state.enemies) {
    if (!e.active || e.friendly) continue;
    const a = enemyArrival(state, e);
    if (a > -0.4 && a < withinSec) {
      e.active = false;
      state.events.push({ type: 'poof', x: e.x, y: e.y });
    }
  }
  for (const o of state.obstacles) {
    if (!o.active) continue;
    const a = obstacleArrival(state, o);
    if (a > -0.4 && a < withinSec) {
      o.active = false;
      state.events.push({ type: 'poof', x: o.x, y: o.y });
    }
  }
}
