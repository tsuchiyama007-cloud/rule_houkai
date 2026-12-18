/**
 * ブラウザ版の描画エンジン（canvaskit.wasm）を public/ にコピーする。
 * npm install のあとに自動で実行される（package.json の postinstall）。
 * public/canvaskit.wasm は .gitignore 済み（約 8MB のため）。
 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const src = path.join(root, 'node_modules', 'canvaskit-wasm', 'bin', 'full', 'canvaskit.wasm');
const dest = path.join(root, 'public', 'canvaskit.wasm');
if (!fs.existsSync(src)) {
  console.warn('canvaskit.wasm が見つかりません（@shopify/react-native-skia が入っているか確認してください）');
  process.exit(0);
}
fs.copyFileSync(src, dest);
console.log('canvaskit.wasm を public/ にコピーしました');
