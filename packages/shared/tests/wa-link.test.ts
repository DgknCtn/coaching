import { expect, it } from 'vitest'
import { waLink } from '../src/wa-link'

// Telefona biçim dayatılmıyor (validation.ts); WhatsApp yalnız ülke kodlu rakam ister.
it.each([
  ['0532 111 22 33', 'https://wa.me/905321112233'],
  ['+90 (532) 111-22-33', 'https://wa.me/905321112233'],
  ['5321112233', 'https://wa.me/905321112233'],
  ['0049 151 23456789', 'https://wa.me/4915123456789'],
  ['+44 7911 123456', 'https://wa.me/447911123456'],
  ['dahili 214', null],
  ['', null],
  [null, null],
])('%s', (phone, link) => expect(waLink(phone)).toBe(link))
