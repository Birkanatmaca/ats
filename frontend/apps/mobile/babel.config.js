// Uygulama kodundaki JSX, yazı boyutu tercihini uygulayan kendi çalışma zamanımızdan geçer
// (src/shared/textScale). node_modules içindeki kütüphaneler standart React çalışma zamanını kullanır.
const preset = require.resolve("babel-preset-expo", { paths: [require.resolve("expo/package.json")] });

module.exports = function (api) {
  api.cache(true);
  return {
    overrides: [
      { exclude: /node_modules/, presets: [[preset, { jsxImportSource: "@/shared/textScale" }]] },
      { include: /node_modules/, presets: [preset] }
    ]
  };
};
