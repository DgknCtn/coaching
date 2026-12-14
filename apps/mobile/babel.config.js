// Babel — Expo ön ayarı (React Compiler app.config.ts'ten açılır).
// ÜRETİMDE console.log/info/debug KALDIRILIR: telefonda kimse okumaz,
// kişisel veri sızdırabilir ve hızı düşürür. error/warn kalır; Sentry'nin
// hata kaydı onlara dayanır. Test ve geliştirmede dokunulmaz.
module.exports = function (api) {
  // api.env() önbelleği ortama göre kendisi ayarlar.
  const production = api.env('production')
  return {
    presets: ['babel-preset-expo'],
    plugins: production ? [['transform-remove-console', { exclude: ['error', 'warn'] }]] : [],
  }
}
