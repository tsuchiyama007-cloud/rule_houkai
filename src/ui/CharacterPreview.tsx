import { Canvas, Picture, createPicture } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import type { CharacterId } from '../data/entities';
import type { SkinId } from '../data/skins';
import { drawCharacter } from '../render/drawCharacter';

/** キャラクターの正面の絵（選択画面用）。locked なら影だけ */
export function CharacterPreview({ id, skin, size, locked }: { id: CharacterId; skin: SkinId; size: number; locked?: boolean }) {
  const picture = useMemo(
    () =>
      createPicture((c) => {
        drawCharacter(c, id, locked ? 'standard' : skin, size / 2, size / 2 + size * 0.04, size * 0.5, size * 0.62, {
          alpha: locked ? 0.18 : 1,
        });
      }),
    [id, skin, size, locked],
  );
  return (
    <Canvas style={{ width: size, height: size }}>
      <Picture picture={picture} />
    </Canvas>
  );
}
