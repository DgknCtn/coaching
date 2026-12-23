// Paketin kendi çözücüsü worklets'in yerel parçasını (jest'te yok) atlar;
// Reanimated'ın yalnız başlatıcısı da aynı nedenle yerelsiz yüklenir.
const worklets = require('react-native-worklets/jest/resolver.js')

module.exports = (request, options) =>
  request === './initializers' && /react-native-reanimated[\\/]src$/.test(options.basedir)
    ? options.defaultResolver(request, { ...options, extensions: options.extensions?.filter(e => !e.includes('native')) })
    : worklets(request, options)
