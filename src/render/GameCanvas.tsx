import { Canvas, Picture, createPicture } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { WORLD_H, WORLD_W } from '../game/config';
import type { GameState } from '../game/types';
import { COLORS, drawGame, rotationFitScale, type Effect } from './drawGame';
import { Skia } from '@shopify/react-native-skia';

type Props = {
  state: GameState;
  effects: Effect[];
  /** 毎フレーム増える数（これが変わると描き直す） */
  frame: number;
  scale: number;
  shakeX: number;
  shakeY: number;
};

/** ワールド（360×640）を scale 倍して描く */
export function GameCanvas({ state, effects, frame, scale, shakeX, shakeY }: Props) {
  const picture = useMemo(
    () =>
      createPicture((c) => {
        c.save();
        c.translate(shakeX, shakeY);
        c.scale(scale, scale);
        const deg = state.fx.rotationDeg;
        if (deg !== 0) {
          // 画面回転（§5-10）：ゲーム画面だけを中心で傾ける。UI は別レイヤーなので傾かない
          const bg = Skia.Paint();
          bg.setColor(Skia.Color(COLORS.pit));
          c.drawRect(Skia.XYWHRect(0, 0, WORLD_W, WORLD_H), bg);
          const k = rotationFitScale(deg);
          c.translate(WORLD_W / 2, WORLD_H / 2);
          c.rotate(deg, 0, 0);
          c.scale(k, k);
          c.translate(-WORLD_W / 2, -WORLD_H / 2);
        }
        drawGame(c, state, effects);
        c.restore();
      }),
    // state は同じオブジェクトを書き換えて進めるので、frame で描き直しを判断する
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [frame, scale, shakeX, shakeY],
  );
  return (
    <Canvas style={{ width: WORLD_W * scale, height: WORLD_H * scale }}>
      <Picture picture={picture} />
    </Canvas>
  );
}
