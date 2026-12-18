/**
 * Android のリリース署名を設定する（Expo の config plugin）。
 * android/ は自動生成なので、直接編集せずにここで build.gradle を書き換える。
 *
 * 環境変数（GitHub Actions の Secrets から渡す）：
 *   ANDROID_KEYSTORE_PATH / ANDROID_KEYSTORE_PASSWORD / ANDROID_KEY_ALIAS / ANDROID_KEY_PASSWORD
 * 環境変数がないときは、従来どおりデバッグ鍵で署名する（ストアには出せないが、手元で試せる APK になる）。
 */
const { withAppBuildGradle } = require('expo/config-plugins');

const RELEASE_BLOCK = `
        release {
            if (System.getenv("ANDROID_KEYSTORE_PATH")) {
                storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD")
            }
        }`;

module.exports = function withAndroidReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let g = cfg.modResults.contents;
    if (!g.includes('ANDROID_KEYSTORE_PATH')) {
      g = g.replace(/signingConfigs\s*\{/, (m) => `${m}${RELEASE_BLOCK}`);
      // buildTypes.release の signingConfig だけを差し替える
      g = g.replace(
        /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
        '$1signingConfig System.getenv("ANDROID_KEYSTORE_PATH") ? signingConfigs.release : signingConfigs.debug',
      );
    }
    cfg.modResults.contents = g;
    return cfg;
  });
};
