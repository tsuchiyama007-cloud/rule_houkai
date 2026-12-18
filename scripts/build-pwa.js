/**
 * PWA（ブラウザ版）を dist/ に書き出す。
 * - expo export --platform web
 * - public/ の中身（manifest・Service Worker・アイコン・canvaskit.wasm）は expo export がコピーする
 * - Service Worker のキャッシュ名に今回のビルドの識別子を入れる（更新を確実に反映させるため）
 * 使い方：npm run build:pwa   （GitHub Pages 用は EXPO_BASE_URL=/リポジトリ名 を付ける。Actions が自動で付ける）
 */
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');

require('./copy-canvaskit.js');
fs.rmSync(dist, { recursive: true, force: true });
execSync('npx expo export --platform web', { cwd: root, stdio: 'inherit', env: { ...process.env, CI: '1' } });

for (const f of ['canvaskit.wasm', 'sw.js', 'manifest.webmanifest', 'icons/icon-192.png', 'privacy.html']) {
  if (!fs.existsSync(path.join(dist, f))) throw new Error(`dist/${f} がありません`);
}

const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const buildId = crypto.createHash('sha256').update(html).digest('hex').slice(0, 10);
const swPath = path.join(dist, 'sw.js');
const sw = fs.readFileSync(swPath, 'utf8');
fs.writeFileSync(swPath, sw.replace("const CACHE = 'rule-houkai-dev';", `const CACHE = 'rule-houkai-${buildId}';`));
// GitHub Pages で「_」から始まるフォルダ（_expo）を配信させるため
fs.writeFileSync(path.join(dist, '.nojekyll'), '');
console.log(`PWA を dist/ に書き出しました（キャッシュ: rule-houkai-${buildId}）`);
