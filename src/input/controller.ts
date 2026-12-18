/**
 * 入力のまとめ役。タッチ（複数指）・マウス・キーボードを受け取り、ステップごとの GameInput にする。
 * 画面に依存しない純粋な TypeScript（テストできるように）。
 *
 * - ボタン（攻撃・特殊能力）の上で始まったタッチはボタン扱い。
 * - それ以外の場所で始まったタッチはドラッグ移動：指が動いた分だけプレイヤーを動かす（相対移動）。
 *   指で自機が隠れず、画面のどこを触っても操作できる（§3-1 左右スワイプ）。
 * - 指が動いた量（dragDx）だけを渡し、向きの反転（左右反転ルール）は engine が行う。
 *   こうすると、ドラッグ中にルールが変わっても自機が飛ばない。
 */
import type { GameInput } from '../game/types';

const DRAG_QUANT = 8;

export type Rect = { x: number; y: number; w: number; h: number };
export type ButtonId = 'attack' | 'ability';

type Pointer = { kind: 'drag'; x: number; lastTakenX: number } | { kind: 'button'; id: ButtonId };

export class InputController {
  private pointers = new Map<string, Pointer>();
  private keys = new Set<string>();
  private attackPresses = 0;
  private abilityPresses = 0;
  private dragRemainder = 0;
  /** 画面のピクセル → ワールド座標の倍率（画面が大きいほど小さい） */
  worldPerPixel = 1;
  buttons: Partial<Record<ButtonId, Rect>> = {};

  private hitButton(x: number, y: number): ButtonId | null {
    for (const [id, r] of Object.entries(this.buttons) as [ButtonId, Rect][]) {
      // 指は太いので、見た目より 12px 広く判定する
      const pad = 12;
      if (x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad) return id;
    }
    return null;
  }

  pointerDown(id: string, x: number, y: number) {
    const button = this.hitButton(x, y);
    if (button) {
      this.pointers.set(id, { kind: 'button', id: button });
      if (button === 'attack') this.attackPresses++;
      else this.abilityPresses++;
      return;
    }
    this.pointers.set(id, { kind: 'drag', x, lastTakenX: x });
  }

  pointerMove(id: string, x: number) {
    const p = this.pointers.get(id);
    if (p?.kind === 'drag') p.x = x;
  }

  pointerUp(id: string) {
    this.pointers.delete(id);
  }

  keyDown(key: string, repeat = false) {
    if (!repeat && isAttackKey(key)) this.attackPresses++;
    if (!repeat && isAbilityKey(key)) this.abilityPresses++;
    this.keys.add(key);
  }

  keyUp(key: string) {
    this.keys.delete(key);
  }

  /** 指を離した・画面が隠れた時など、押しっぱなしを全部解除する */
  reset() {
    this.pointers.clear();
    this.keys.clear();
    this.attackPresses = 0;
    this.abilityPresses = 0;
    this.dragRemainder = 0;
  }

  isPressed(id: ButtonId): boolean {
    for (const p of this.pointers.values()) if (p.kind === 'button' && p.id === id) return true;
    if (id === 'attack') return [...this.keys].some(isAttackKey);
    return [...this.keys].some(isAbilityKey);
  }

  /** 1 ステップ分の入力を作る。押下回数はここで消費する */
  take(): GameInput {
    // 複数の指でドラッグしていたら、動いた量を合計する。
    // 1/8 単位に丸め、端数は次のステップへ持ち越す（合計の移動量は変わらず、リプレイの記録が小さくなる）
    let dragActive = false;
    let raw = this.dragRemainder;
    for (const p of this.pointers.values()) {
      if (p.kind !== 'drag') continue;
      dragActive = true;
      raw += (p.x - p.lastTakenX) * this.worldPerPixel;
      p.lastTakenX = p.x;
    }
    const dragDx = dragActive ? Math.round(raw * DRAG_QUANT) / DRAG_QUANT : 0;
    this.dragRemainder = dragActive ? raw - dragDx : 0;

    const left = [...this.keys].some((k) => k === 'ArrowLeft' || k === 'a' || k === 'A');
    const right = [...this.keys].some((k) => k === 'ArrowRight' || k === 'd' || k === 'D');
    const moveAxis = (right ? 1 : 0) - (left ? 1 : 0);

    const input: GameInput = {
      moveAxis,
      dragActive,
      dragDx,
      attackPressed: this.attackPresses,
      attackHeld: this.isPressed('attack'),
      abilityPressed: this.abilityPresses,
    };
    this.attackPresses = 0;
    this.abilityPresses = 0;
    return input;
  }
}

function isAttackKey(k: string) {
  return k === ' ' || k === 'j' || k === 'J' || k === 'z' || k === 'Z';
}
function isAbilityKey(k: string) {
  return k === 'Shift' || k === 'k' || k === 'K' || k === 'x' || k === 'X';
}
