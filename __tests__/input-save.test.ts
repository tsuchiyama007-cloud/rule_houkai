import { InputController } from '../src/input/controller';
import { applyPlay as applyRecord } from '../src/game/progress';
import { DEFAULT_SAVE, migrate } from '../src/systems/save';
import { formatSec } from '../src/ui/format';

describe('入力（InputController）', () => {
  const make = () => {
    const c = new InputController();
    c.worldPerPixel = 0.5;
    c.buttons = { attack: { x: 300, y: 700, w: 80, h: 80 } };
    return c;
  };

  test('ドラッグは、前回から指が動いた分（倍率つき）を渡す', () => {
    const c = make();
    c.pointerDown('a', 100, 300);
    c.pointerMove('a', 160);
    expect(c.take()).toMatchObject({ dragActive: true, dragDx: 30 });
    c.pointerMove('a', 150);
    expect(c.take().dragDx).toBe(-5);
    expect(c.take().dragDx).toBe(0);
    c.pointerUp('a');
    expect(c.take()).toMatchObject({ dragActive: false, dragDx: 0 });
  });

  test('攻撃ボタンの上のタッチはドラッグにならず、押下は 1 回だけ数える', () => {
    const c = make();
    c.pointerDown('b', 340, 740);
    const first = c.take();
    expect(first.attackPressed).toBe(1);
    expect(first.attackHeld).toBe(true);
    expect(first.dragActive).toBe(false);
    expect(c.take().attackPressed).toBe(0);
  });

  test('移動しながら攻撃（2 本指）できる', () => {
    const c = make();
    c.pointerDown('a', 100, 300);
    c.pointerDown('b', 340, 740);
    c.pointerMove('a', 120);
    const i = c.take();
    expect(i.dragDx).toBe(10);
    expect(i.attackPressed).toBe(1);
  });

  test('キー：押しっぱなしの自動リピートは押下に数えない', () => {
    const c = make();
    c.keyDown(' ');
    c.keyDown(' ', true);
    c.keyDown('ArrowLeft');
    const i = c.take();
    expect(i.attackPressed).toBe(1);
    expect(i.moveAxis).toBe(-1);
    c.reset();
    expect(c.take().moveAxis).toBe(0);
  });
});

describe('保存データ', () => {
  test('壊れたデータや古いデータは既定値で補う', () => {
    expect(migrate(null)).toEqual(DEFAULT_SAVE);
    expect(migrate('x')).toEqual(DEFAULT_SAVE);
    const m = migrate({ highScore: 500, settings: { sound: false } });
    expect(m.highScore).toBe(500);
    expect(m.settings).toEqual({ sound: false, bgm: true, vibration: true });
    expect(migrate({ clears: 1 }).tutorialSeen).toBe(true); // 遊んだことがある人には遊び方を自動で出さない
    expect(migrate(null).tutorialSeen).toBe(false);
    expect(m.unlockedCharacters).toEqual(['salaryman']);
  });

  test('ハイスコア・最速タイム・回数を更新する', () => {
    let r = applyRecord(DEFAULT_SAVE, { cleared: false, score: 800, clearSec: null });
    expect(r).toMatchObject({ newHighScore: true, newBestTime: false });
    expect(r.save.gameOvers).toBe(1);
    r = applyRecord(r.save, { cleared: true, score: 3000, clearSec: 120.2 });
    expect(r.save).toMatchObject({ highScore: 3000, bestClearSec: 120.2, clears: 1 });
    r = applyRecord(r.save, { cleared: true, score: 2000, clearSec: 121 });
    expect(r).toMatchObject({ newHighScore: false, newBestTime: false });
    expect(r.save.highScore).toBe(3000);
  });
});

test('出会ったルール・組み合わせを記録し、初めてのものだけ NEW にする', () => {
  let r = applyRecord(DEFAULT_SAVE, { cleared: false, score: 0, clearSec: null, rules: ['mirror', 'turbo'], combos: ['mirror+turbo'] });
  expect(r.newRules).toEqual(['mirror', 'turbo']);
  expect(r.newCombos).toEqual(['mirror+turbo']);
  r = applyRecord(r.save, { cleared: false, score: 0, clearSec: null, rules: ['turbo', 'giant'], combos: ['mirror+turbo'] });
  expect(r.newRules).toEqual(['giant']);
  expect(r.newCombos).toEqual([]);
  expect(r.save.discoveredRules).toEqual(['mirror', 'turbo', 'giant']);
});

test('時間の表示', () => {
  expect(formatSec(65.34)).toBe('1:05.3');
  expect(formatSec(119.6, 0)).toBe('2:00');
  expect(formatSec(5, 0)).toBe('0:05');
});
