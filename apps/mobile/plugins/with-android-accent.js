// Android tema vurgu rengi: sistem pencerelerinin düğmeleri, seçim ve imleç.
// Verilmezse Material'ın camgöbeği kullanılır.
const { AndroidConfig, withAndroidColors, withAndroidColorsNight, withAndroidStyles } = require('expo/config-plugins')

const NAME = 'colorAccent'

const setAccent = xml =>
  AndroidConfig.Styles.assignStylesValue(xml, { add: true, parent: AndroidConfig.Styles.getAppThemeGroup(), name: NAME, value: `@color/${NAME}` })

const setColor = (withMod, value) => config =>
  withMod(config, c => {
    c.modResults = AndroidConfig.Colors.assignColorValue(c.modResults, { name: NAME, value })
    return c
  })

module.exports = (config, { light, dark }) => {
  config = setColor(withAndroidColors, light)(config)
  config = setColor(withAndroidColorsNight, dark)(config)
  return withAndroidStyles(config, c => {
    c.modResults = setAccent(c.modResults)
    return c
  })
}
module.exports.setAccent = setAccent
