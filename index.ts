import { registerRootComponent } from 'expo';
import { Platform } from 'react-native';

/**
 * ブラウザでは、描画エンジン（CanvasKit = canvaskit.wasm）を読み込んでから画面を出す。
 * canvaskit.wasm は public/ に置かれ（npm install 時に自動コピー）、PWA ではアプリと同じフォルダから読む。
 */
if (Platform.OS === 'web') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { LoadSkiaWeb } = require('@shopify/react-native-skia/lib/module/web');
  LoadSkiaWeb({ locateFile: (file: string) => new URL(file, document.baseURI).toString() })
    .then(() => registerRootComponent(require('./App').default))
    .catch((e: unknown) => {
      const root = document.getElementById('root');
      if (root) root.textContent = '読み込みに失敗しました。ページを再読み込みしてください。';
      console.error(e);
    });
} else {
  registerRootComponent(require('./App').default);
}
