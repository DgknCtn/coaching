import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readRepo } from './helpers/repo'

// YÖNETİCİ İKİ AŞAMALI DOĞRULAMA (İnceleme raporu P0-2, migration 177).
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

describe('yönetim yetkisi aal2 ister', () => {
  it('is_platform_admin bayrağa ek olarak aal2 oturum istiyor (tek kaynak)', () => {
    const sql = readRepo('supabase/migrations/177_admin_requires_mfa.sql')
    expect(sql).toMatch(/AND COALESCE\(auth\.jwt\(\) ->> 'aal', 'aal1'\) = 'aal2'/)
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.is_platform_admin\(\) FROM PUBLIC, anon;/)
  })
  it('admin layout bayraklı ama doğrulanmamış oturumu doğrulamaya yönlendirir', () => {
    const layout = read('app/admin/layout.tsx')
    expect(layout).toMatch(/redirect\(own\?\.is_platform_admin \? '\/yonetici-dogrulama' : '\/'\)/)
  })
  it('doğrulama sayfası /admin dışında (yönlendirme döngüsü olmasın) ve aal2 ise panele döner', () => {
    expect(existsSync(join(process.cwd(), 'app/admin/yonetici-dogrulama'))).toBe(false)
    const page = read('app/yonetici-dogrulama/page.tsx')
    expect(page).toMatch(/if \(aal\?\.currentLevel === 'aal2'\) redirect\('\/admin'\)/)
    expect(page).toMatch(/if \(!own\?\.is_platform_admin\) redirect\('\/'\)/)
  })
})
