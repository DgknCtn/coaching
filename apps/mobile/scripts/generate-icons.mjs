// MOBİL İKONLAR — brand/izlogo.png'den (web'in scripts/generate-icons.mjs
// ile aynı krem zemin). Mağaza için son tasarım F7'de; bu dosyalar Expo
// şablonunun logosunun yerine geçici değil, markanın kendisi.
// Kullanım (apps/mobile içinden): node scripts/generate-icons.mjs
import sharp from 'sharp'

const SRC = '../../brand/izlogo.png'
const OUT = 'assets/images'
const CREAM = { r: 0xf6, g: 0xef, b: 0xe8, alpha: 1 }
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 }
const SIZE = 1024

const logo = await sharp(SRC).trim().png().toBuffer()

async function place(scale, background) {
  const inner = Math.round(SIZE * scale)
  const fitted = await sharp(logo).resize(inner, inner, { fit: 'contain', background: CLEAR }).toBuffer()
  return sharp({ create: { width: SIZE, height: SIZE, channels: 4, background } })
    .composite([{ input: fitted, gravity: 'center' }])
    .png()
}

// iOS: saydamlık kabul edilmez, zemin dolu.
await (await place(0.78, CREAM)).flatten({ background: CREAM }).toFile(`${OUT}/icon.png`)
// Android uyarlanabilir ikon: ön plan güvenli alanda (~%66), zemin ayrı.
await (await place(0.6, CLEAR)).toFile(`${OUT}/android-icon-foreground.png`)
await sharp({ create: { width: SIZE, height: SIZE, channels: 4, background: CREAM } }).png().toFile(`${OUT}/android-icon-background.png`)
// Tek renkli (Android 13 temalı ikon): siluet.
const mono = await sharp(await (await place(0.6, CLEAR)).toBuffer())
  .ensureAlpha()
  .extractChannel('alpha')
  .toBuffer()
await sharp({ create: { width: SIZE, height: SIZE, channels: 3, background: { r: 255, g: 255, b: 255 } } })
  .joinChannel(mono)
  .png()
  .toFile(`${OUT}/android-icon-monochrome.png`)
// Açılış ekranı: saydam logo, zemini app.config belirler.
await sharp(await (await place(0.9, CLEAR)).toBuffer()).resize(512, 512).toFile(`${OUT}/splash-icon.png`)
console.log('ikonlar üretildi')
