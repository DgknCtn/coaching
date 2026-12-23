/// <reference types="node" />
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

// KAYNAK KURALLARI: aynı şey tek bileşenden çizilir, yoksa düzeltme bir
// ekranda yapılıp öbüründe unutuluyor.
const SRC = join(__dirname, '../src')
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap(n => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : []
  })
const uses = (pattern: RegExp, except: string[] = []) =>
  files(SRC)
    .filter(f => !except.includes(relative(SRC, f)) && pattern.test(readFileSync(f, 'utf8')))
    .map(f => relative(SRC, f))

test('simge yalnız ui/icon ile çizilir (Android yazı ölçeği düzeltmesi orada)', () => {
  expect(uses(/<SymbolView\b/, ['ui/icon.tsx'])).toEqual([])
})

test('anahtar yalnız ui/switch ile çizilir (Android topuzu marka renginde)', () => {
  expect(uses(/import \{[^}]*\bSwitch\b[^}]*\} from 'react-native'/, ['ui/switch.tsx'])).toEqual([])
})

test('yazı kutusu gömülü yazı tipini kullanır', () => {
  // pin-input'un kutusu görünmez; rakamlar Text ile çizilir.
  const bare = uses(/<TextInput\b/, ['ui/pin-input.tsx']).filter(f => !/inputText/.test(readFileSync(join(SRC, f), 'utf8')))
  expect(bare).toEqual([])
})

test('kart elle çizilmez: kenarlık + kart köşesi yerine Card', () => {
  // Kenarlığı bir şey ANLATAN kutular (seçili çip, uyarı) serbest: onlar ui/ içinde.
  expect(uses(/borderWidth: (1|StyleSheet\.hairlineWidth), borderRadius: radius\.(lg|xl)/).filter(f => !f.startsWith('ui/'))).toEqual([])
})

test('yan yana düğmeler ActionRow ile dizilir (büyük yazıda alt alta geçer)', () => {
  expect(uses(/<View style=\{styles\.flex\}>\s*<Button\b/)).toEqual([])
})

test('ok işareti harf değil simgedir (yazı tipinde küçük ve kaymış çıkıyor)', () => {
  // "Ayarlar › Dönemler" gibi cümle içindeki yol serbest.
  expect(uses(/[▼▲]|(?<!\p{L} )[‹›]|[‹›](?! \p{L})/u)).toEqual([])
})
