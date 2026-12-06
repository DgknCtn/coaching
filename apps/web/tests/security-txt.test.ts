import { describe, expect, it } from 'vitest'
import { BRAND } from '@/lib/brand'
import { readRepo } from './helpers/repo'

// İnceleme raporu §6.1: /.well-known/security.txt (RFC 9116). Expires
// geçerse dosya geçersiz sayılır; bu test o günden önce tarihi yenilemeyi
// hatırlatır. Middleware .txt uzantısını eşlemediği için oturum istemez.
const txt = readRepo('apps/web/public/.well-known/security.txt')
const field = (name: string) => txt.match(new RegExp(`^${name}: (.+)$`, 'm'))?.[1]

describe('security.txt', () => {
  it('iletişim markanın adresi', () => {
    expect(field('Contact')).toBe(`mailto:${BRAND.contactEmail}`)
  })

  it('süresi en az 30 gün sonra doluyor, en fazla bir yıl ileride', () => {
    const expires = Date.parse(field('Expires') ?? '')
    const day = 24 * 60 * 60 * 1000
    expect(expires - Date.now()).toBeGreaterThan(30 * day)
    expect(expires - Date.now()).toBeLessThan(366 * day)
  })
})
