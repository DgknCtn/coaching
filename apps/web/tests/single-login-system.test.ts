import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { readRepo, REPO_ROOT } from './helpers/repo'

// TEK GİRİŞ SİSTEMİ: öğrencinin ve velinin hesabını öğretmen açar
// (kullanıcı adı + PIN). E-postalı davet bağlantısı oluşturma kaldırıldı:
// iki yol yan yana kafa karıştırıyordu. Eski bağlantılar yalnız iptal
// edilebilir; kabul sayfası süresi dolana kadar çalışır.
describe('tek giriş sistemi', () => {
  it('web: davet oluşturma penceresi ve eylemi yok', () => {
    expect(existsSync(join(REPO_ROOT, 'apps/web/app/(dashboard)/teacher/students/[studentId]/invite-dialog.tsx'))).toBe(false)
    expect(readRepo('apps/web/app/(dashboard)/teacher/students/[studentId]/invite-actions.ts')).not.toMatch(/createInvite/)
    expect(readRepo('apps/web/lib/invites-core.ts')).not.toMatch(/export async function createInvite/)
    expect(readRepo('apps/web/app/(dashboard)/teacher/students/[studentId]/page.tsx')).not.toMatch(/InviteDialog/)
  })

  it('mobil API: davet oluşturma işlemi kabul edilmez', () => {
    const route = readRepo('apps/web/app/api/mobile/member-logins/route.ts')
    expect(route).not.toMatch(/z\.literal\('invite'\)/)
    expect(route).toMatch(/z\.literal\('revokeInvite'\)/)
  })

  it('mobil uygulama: davet bağlantısı oluşturulmaz', () => {
    const screen = readRepo('apps/mobile/src/app/(teacher)/ogrenci-erisim.tsx')
    expect(screen).not.toMatch(/op: 'invite'/)
    expect(screen).not.toMatch(/Bağlantı oluştur/)
  })
})
