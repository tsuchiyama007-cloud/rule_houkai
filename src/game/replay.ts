/**
 * リプレイ（入力の記録と再生。§12「同じシード・同じ入力なら同じ展開」）。
 * 1 ステップごとの入力を、同じ入力が続く分をまとめて（ランレングス）記録する。
 * 将来のオンラインランキングでは、サーバーがこの記録を再生してスコアを確かめられる（不正対策）。
 */
import { createGame, step, type GameOptions } from './engine';
import { computeScore } from './score';
import type { GameInput, GameState } from './types';

/** [続いたステップ数, moveAxis, dragActive(0/1), dragDx, attackPressed, attackHeld(0/1), abilityPressed] */
export type ReplayRun = [number, number, number, number, number, number, number];
export type ReplayLog = { v: 1; seed: number; opts: Pick<GameOptions, 'ability'>; runs: ReplayRun[] };

const pack = (i: GameInput): Omit<ReplayRun, 0> =>
  [i.moveAxis, i.dragActive ? 1 : 0, i.dragDx, i.attackPressed, i.attackHeld ? 1 : 0, i.abilityPressed] as unknown as Omit<ReplayRun, 0>;

export class ReplayRecorder {
  runs: ReplayRun[] = [];
  constructor(private seed: number, private opts: Pick<GameOptions, 'ability'>) {}

  push(input: GameInput) {
    const p = pack(input) as unknown as number[];
    const last = this.runs[this.runs.length - 1];
    if (last && last.slice(1).every((v, k) => v === p[k])) last[0]++;
    else this.runs.push([1, ...p] as ReplayRun);
  }

  log(): ReplayLog {
    return { v: 1, seed: this.seed, opts: { ...this.opts }, runs: this.runs.map((r) => [...r] as ReplayRun) };
  }
}

export function unpack(r: ReplayRun): GameInput {
  return {
    moveAxis: r[1],
    dragActive: r[2] === 1,
    dragDx: r[3],
    attackPressed: r[4],
    attackHeld: r[5] === 1,
    abilityPressed: r[6],
  };
}

/** 記録を最初から再生して、最後の状態を返す */
export function playReplay(log: ReplayLog): GameState {
  const s = createGame(log.seed, { ability: log.opts.ability });
  for (const r of log.runs) {
    const input = unpack(r);
    for (let i = 0; i < r[0] && s.status === 'playing'; i++) step(s, input);
  }
  return s;
}

/** 記録したスコアが、再生した結果と一致するか */
export function verifyReplay(log: ReplayLog, score: number): boolean {
  const s = playReplay(log);
  return s.status !== 'playing' && computeScore(s).total === score;
}
