// Metro — Expo varsayılanı + Sentry (source map'te Debug ID). Monorepo
// çözümü Expo'nun varsayılanında (SDK 52+); burada ek ayar yok.
const { getSentryExpoConfig } = require('@sentry/react-native/metro')

module.exports = getSentryExpoConfig(__dirname)
