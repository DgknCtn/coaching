import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { scrubText, scrubUrl } from '../src/scrub'

// Web ve mobil hata kayıtlarının ortak maskesi (K-12). Hata metnine
// karışabilecek her kişisel veri türü için bir örnek.
const ID = '6a16d3e3-516b-4510-a61d-cb547415cd6c'
const JWT = 'eyJhbGciOiJIUzI1.eyJzdWIiOiIxMjM0NTY3.SflKxwRJSMeKKF2QT4fw'

describe('scrubText', () => {
  it.each([
    ['e-posta', 'ali.veli+1@okul.com.tr bulunamadı', '[e-posta] bulunamadı'],
    ['adrese kodlanmış e-posta', 'email=ali%40okul.com', 'email=[e-posta]'],
    ['kimlik', `öğrenci ${ID} yok`, 'öğrenci [id] yok'],
    ['oturum anahtarı', `jwt ${JWT} geçersiz`, 'jwt [token] geçersiz'],
    ['yetki başlığı', 'Bearer abc.def-1', 'Bearer [token]'],
    ['boşluklu telefon', 'numara 0532 123 45 67', 'numara [telefon]'],
    ['ülke kodlu telefon', '+905321234567', '[telefon]'],
    ['PIN', 'pin=1234 yanlış', 'pin=[gizli] yanlış'],
    ['Türkçe harfle başlayan şifre', 'yeni şifre: Ab12', 'yeni şifre: [gizli]'],
    ['JSON alanı', '{"password":"Ab12","x":1}', '{"password":"[gizli]","x":1}'],
    ['davet kodu', 'GET /invite/k0d-123/kabul', 'GET /invite/[kod]/kabul'],
    [
      'Postgres’in alıntıladığı girdi',
      'invalid input syntax for type uuid: "Ayşe Yılmaz"',
      'invalid input syntax for type uuid: "[metin]"',
    ],
    [
      'JSON.parse’ın alıntıladığı metin',
      `Unexpected token 'A', "{"ad": Ayşe}" is not valid JSON`,
      `Unexpected token 'A', "[metin]" is not valid JSON`,
    ],
  ])('%s', (_, input, expected) => {
    expect(scrubText(input)).toBe(expected)
  })

  it('teşhise yarayan teknik metne dokunmaz', () => {
    for (const text of [
      'duplicate key value violates unique constraint "profiles_email_key"',
      "Cannot read properties of undefined (reading 'map')",
      'column "due_date" does not exist',
      'canceling statement due to statement timeout (57014)',
      'Request failed: 500, 20261222143000',
    ]) {
      expect(scrubText(text)).toBe(text)
    }
  })

  it('uzun gövde dökümünü keser', () => {
    expect(scrubText('x'.repeat(5000))).toHaveLength(2000)
  })
})

describe('scrubUrl', () => {
  it('sorguyu ve parçayı atar, yoldaki kimliği ve davet kodunu maskeler', () => {
    expect(scrubUrl(`https://x.test/ogrenci/${ID}?email=a@b.co#k`)).toBe('https://x.test/ogrenci/[id]')
    expect(scrubUrl('/invite/k0d-123?x=1')).toBe('/invite/[kod]')
  })
})

// iOS 16.4 öncesi Safari geriye bakan ifadeyi tanımaz: dosyanın tamamı
// yüklenemez, sayfa boş kalır.
it('geriye bakan ifade (lookbehind) kullanılmaz', () => {
  const code = readFileSync(new URL('../src/scrub.ts', import.meta.url), 'utf8')
  expect(code).not.toMatch(/\(\?<[=!]/)
})
