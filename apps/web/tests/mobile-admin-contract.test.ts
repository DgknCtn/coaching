import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { REPO_ROOT } from './helpers/repo'

// MOBİL YÖNETİCİ PANELİ SÖZLEŞMESİ (P8, plan §8 "rol yoksa 403").
//
// Mobil yönetim ekranları servis anahtarı kullanmaz; web /admin ile aynı
// RPC'leri kullanıcının oturumuyla çağırır. Güvenlik bu yüzden TAMAMEN
// RPC'nin içindeki is_platform_admin() denetimine (bayrak + aal2, 177)
// dayanır. Bu test: mobilin çağırdığı her yönetim RPC'sinin EN SON
// tanımında o denetim var mı ve oturumsuz (anon) role açılmamış mı.

const MOBILE_SRC = join(REPO_ROOT, 'apps/mobile/src')
const MIGRATIONS = join(REPO_ROOT, 'supabase/migrations')

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap(e => {
    const p = join(dir, e)
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(e) ? [p] : []
  })

const adminRpcsUsedByMobile = [
  ...new Set(
    files(MOBILE_SRC).flatMap(f =>
      // adminRpc('admin_x') / .rpc('admin_x') / işlem tablosundaki rpc: 'admin_x'
      [...readFileSync(f, 'utf8').matchAll(/(?:adminRpc(?:<[^>]*>)?\(|\.rpc\(|\brpc:)\s*'(admin_[a-z_]+)'/g)].map(m => m[1])
    )
  ),
].sort()

const migrations = readdirSync(MIGRATIONS)
  .filter(f => f.endsWith('.sql'))
  .sort()
  .map(f => ({ f, sql: readFileSync(join(MIGRATIONS, f), 'utf8') }))

/** Fonksiyonun en son CREATE [OR REPLACE] FUNCTION gövdesi. */
function latestDefinition(name: string): { file: string; body: string } | null {
  let found: { file: string; body: string } | null = null
  const head = new RegExp(`CREATE\\s+(?:OR\\s+REPLACE\\s+)?FUNCTION\\s+public\\.${name}\\s*\\(`, 'i')
  for (const { f, sql } of migrations) {
    const m = head.exec(sql)
    if (!m) continue
    const rest = sql.slice(m.index)
    const tag = /AS\s+(\$[a-z_]*\$)/i.exec(rest)
    if (!tag) continue
    const start = rest.indexOf(tag[1]) + tag[1].length
    const end = rest.indexOf(tag[1], start)
    found = { file: f, body: rest.slice(start, end) }
  }
  return found
}

describe('mobil yönetim RPC sözleşmesi', () => {
  it("tarama mobildeki yönetim RPC'lerini buluyor (okuma ve işlemler)", () => {
    for (const name of ['admin_overview', 'admin_list_workspaces', 'admin_extend_trial', 'admin_set_workspace_status'])
      expect(adminRpcsUsedByMobile).toContain(name)
  })

  it.each(adminRpcsUsedByMobile)('%s: en son tanımı is_platform_admin() denetliyor', name => {
    const def = latestDefinition(name)
    expect(def, `${name} migration'larda bulunamadı`).not.toBeNull()
    expect(def!.body, `${name} (${def!.file}) yönetici denetimi yapmıyor`).toMatch(/is_platform_admin\(\)/)
  })

  it.each(adminRpcsUsedByMobile)('%s: anon role yetki verilmemiş', name => {
    const grantsToAnon = migrations.filter(({ sql }) =>
      new RegExp(`GRANT\\s+EXECUTE\\s+ON\\s+FUNCTION\\s+public\\.${name}\\b[^;]*\\bTO\\b[^;]*\\banon\\b`, 'i').test(sql)
    )
    expect(grantsToAnon.map(m => m.f)).toEqual([])
  })

  it('mobil yönetim kodu servis istemcisi kullanmıyor', () => {
    const admin = files(MOBILE_SRC).filter(f => /[\\/](admin|yonetim)[\\/]/.test(f))
    expect(admin.length).toBeGreaterThan(0)
    for (const f of admin) expect(readFileSync(f, 'utf8')).not.toMatch(/service_role|SERVICE_ROLE|createServiceClient/)
  })
})
