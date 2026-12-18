/**
 * app.json の設定に、ビルド時だけ決まる値を足す。
 * EXPO_BASE_URL：GitHub Pages など、サブフォルダ（/rule-houkai）で公開するときのパス。
 * APP_BUILD_NUMBER：ストアに出すたびに増やす番号（Android の versionCode・iPhone の buildNumber）。
 *   GitHub Actions では実行回数（run_number）を自動で入れる。ストアは同じ番号を 2 回受け付けない。
 */
module.exports = ({ config }) => {
  const build = Number(process.env.APP_BUILD_NUMBER);
  const hasBuild = Number.isInteger(build) && build > 0;
  return {
    ...config,
    android: { ...config.android, ...(hasBuild ? { versionCode: build } : {}) },
    ios: { ...config.ios, ...(hasBuild ? { buildNumber: String(build) } : {}) },
    experiments: {
      ...(config.experiments ?? {}),
      baseUrl: process.env.EXPO_BASE_URL || undefined,
    },
  };
};
