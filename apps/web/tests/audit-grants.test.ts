import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { REPO_ROOT } from './helpers/repo'

// DENETİM 2026-11 · fonksiyon yetkilerinin geri açılmadığının kanıtı.
//
// Bu fonksiyonlar oturum açmış her kullanıcıya açıktı (163'ün başlığı).
// Test, migration'ları sırayla okuyup her fonksiyon için istemci
// rollerine (anon, authenticated, PUBLIC) verilen son durumu hesaplar:
// son REVOKE'tan sonra bu rollere yeni bir GRANT gelmemiş olmalı ve
// servis rolü yetkisini korumalı. Kimlik bilgisi gerektirmez; CI'da
// her koşuda çalışır.

const DIR = join(REPO_ROOT, 'supabase/migrations')

const MIGRATIONS = readdirSync(DIR)
  .filter(f => /^\d{3}_.*\.sql$/.test(f))
  .sort()
  .map(name => ({
    name,
    sql: readFileSync(join(DIR, name), 'utf8')
      .split(/\r?\n/)
      .filter(l => !l.trimStart().startsWith('--'))
      .join('\n'),
  }))

const CLIENT_ROLES = ['anon', 'authenticated', 'public']

type GrantEvent = { file: string; kind: 'grant' | 'revoke'; roles: string[] }

/** Bir fonksiyona dair GRANT/REVOKE EXECUTE olayları, migration sırasıyla. */
export function grantEvents(fn: string): GrantEvent[] {
  const re = new RegExp(
    String.raw`\b(GRANT|REVOKE)\s+(?:ALL|EXECUTE)\s+ON\s+FUNCTION\s+(?:public\.)?${fn}\s*\([^)]*\)\s*(TO|FROM)\s+([^;]+);`,
    'gi'
  )
  const out: GrantEvent[] = []
  for (const { name, sql } of MIGRATIONS) {
    for (const m of sql.matchAll(re)) {
      out.push({
        file: name,
        kind: m[1].toUpperCase() === 'GRANT' ? 'grant' : 'revoke',
        roles: m[3].split(',').map(r => r.trim().toLowerCase()),
      })
    }
  }
  return out
}

/** Son durum: istemci rollerinden hangisi hâlâ açık, servis rolü açık mı. */
export function finalClientState(fn: string) {
  const events = grantEvents(fn)
  const open = new Set<string>()
  let service = false
  for (const e of events) {
    for (const r of e.roles) {
      if (e.kind === 'grant') {
        if (CLIENT_ROLES.includes(r)) open.add(r)
        if (r === 'service_role') service = true
      } else {
        open.delete(r)
        if (r === 'service_role') service = false
      }
    }
  }
  // Varsayılan yetki authenticated'a verildiği için (109), istemci
  // rollerinden açıkça REVOKE edilmemiş bir rol açık sayılır.
  const revokedOnce = (role: string) => events.some(e => e.kind === 'revoke' && e.roles.includes(role))
  for (const r of ['anon', 'authenticated']) if (!revokedOnce(r)) open.add(r)
  return { open: [...open].sort(), service, events }
}

describe('K-01 · settle_billing_order yalnız servis rolüne açık', () => {
  it('istemci rolleri kapalı, servis rolü açık', () => {
    const s = finalClientState('settle_billing_order')
    expect(s.open, `Açık roller: ${s.open.join(', ')}`).toEqual([])
    expect(s.service).toBe(true)
  })

  it('uygulamada yalnız servis istemcisi kullanan callback çağırıyor', () => {
    // P0-3 (05.12.2026): işleme kuralları ortak dosyada (settle.ts); onu
    // yalnız servis istemcisi kullanan iki giriş noktası çağırır.
    const callers = grepApp(/rpc\('settle_billing_order'/)
    expect(callers).toEqual(['lib/billing/settle.ts'])
    expect(grepApp(/applyCheckoutResult\(|reconcileTokenedOrders\(/).filter(f => !f.startsWith('lib/billing/')).sort())
      .toEqual(['app/api/billing/callback/route.ts', 'app/api/cron/hatirlatmalar/route.ts'])
    for (const f of ['app/api/billing/callback/route.ts', 'app/api/cron/hatirlatmalar/route.ts']) {
      expect(readFileSync(join(process.cwd(), f), 'utf8')).toMatch(/createServiceClient/)
    }
  })

  it('ödeme başlatma sipariş satırını doğrudan güncellemiyor', () => {
    const src = readFileSync(join(process.cwd(), 'app/(dashboard)/teacher/ayarlar/abonelik/actions.ts'), 'utf8')
    expect(src).not.toMatch(/from\('billing_orders'\)\s*\.update/)
    expect(src).toMatch(/rpc\('attach_checkout_token'/)
  })

  it('sahibe açılan dar fonksiyonlar sahiplik ve durum denetliyor', () => {
    const sql = MIGRATIONS.find(m => m.name.startsWith('163_'))!.sql
    for (const fn of ['attach_checkout_token', 'abandon_own_billing_order']) {
      const body = sql.slice(sql.indexOf(`FUNCTION public.${fn}(`))
      const end = body.indexOf('$fn$;')
      const def = body.slice(0, end)
      expect(def, fn).toMatch(/has_workspace_role\(v_order\.workspace_id, ARRAY\['owner'\]\)/)
      expect(def, fn).toMatch(/v_order\.status <> 'pending' OR v_order\.provider_token IS NOT NULL/)
    }
  })
})

/** Uygulama kodunda deseni içeren dosyalar (testler hariç). */
function grepApp(pattern: RegExp): string[] {
  const hits: string[] = []
  const walk = (dir: string) => {
    for (const ent of readdirSync(join(process.cwd(), dir), { withFileTypes: true })) {
      const rel = `${dir}/${ent.name}`
      if (ent.isDirectory()) {
        if (ent.name === 'node_modules' || ent.name.startsWith('.')) continue
        walk(rel)
      } else if (/\.(ts|tsx)$/.test(ent.name) && pattern.test(readFileSync(join(process.cwd(), rel), 'utf8'))) {
        hits.push(rel)
      }
    }
  }
  walk('app')
  walk('lib')
  return hits.sort()
}

describe('Y-01 · _copy_book_tree yalnız servis rolüne açık', () => {
  it('istemci rolleri kapalı', () => {
    const s = finalClientState('_copy_book_tree')
    expect(s.open, `Açık roller: ${s.open.join(', ')}`).toEqual([])
    expect(s.service).toBe(true)
  })
  it('uygulama kodu doğrudan çağırmıyor (yalnız definer fonksiyonlar)', () => {
    expect(grepApp(/rpc\('_copy_book_tree'/)).toEqual([])
  })
})

describe('O-01 · fail_billing_order yalnız servis rolüne açık', () => {
  it('istemci rolleri kapalı', () => {
    const s = finalClientState('fail_billing_order')
    expect(s.open, `Açık roller: ${s.open.join(', ')}`).toEqual([])
    expect(s.service).toBe(true)
  })
  it('uygulamada yalnız servis istemcisi kullanan callback çağırıyor', () => {
    expect(grepApp(/rpc\('fail_billing_order'/).sort()).toEqual(['lib/billing/reconcile.ts', 'lib/billing/settle.ts'])
  })
})

describe('K-02 · workspaces istemciden güncellenemez', () => {
  const idx = MIGRATIONS.findIndex(m => m.name.startsWith('163_'))
  it('163 politikayı kaldırıyor ve UPDATE yetkisini geri alıyor', () => {
    const sql = MIGRATIONS[idx].sql
    expect(sql).toMatch(/DROP POLICY IF EXISTS "workspaces_update_owner" ON public\.workspaces;/)
    expect(sql).toMatch(/REVOKE UPDATE ON public\.workspaces FROM anon, authenticated;/)
  })
  it('sonraki migration\'lar UPDATE yolunu yeniden açmıyor', () => {
    const later = MIGRATIONS.slice(idx + 1)
    const ihlal = later.filter(m =>
      /CREATE\s+POLICY[^;]*ON\s+(?:public\.)?workspaces\s+(?:AS\s+\w+\s+)?FOR\s+(UPDATE|ALL)/i.test(m.sql) ||
      /GRANT\s+[^;]*\b(UPDATE|ALL)\b[^;]*ON\s+(?:TABLE\s+)?(?:public\.)?workspaces\b[^;]*TO\s+[^;]*\b(authenticated|anon|public)\b/i.test(m.sql)
    )
    expect(ihlal.map(m => m.name)).toEqual([])
  })
  it('uygulama workspaces satırını doğrudan güncellemiyor', () => {
    expect(grepApp(/from\('workspaces'\)\s*\.(update|upsert)/)).toEqual([])
  })
})

describe('O-02 · check_rate_limit yalnız servis rolüne açık', () => {
  it('istemci rolleri kapalı', () => {
    const s = finalClientState('check_rate_limit')
    expect(s.open, `Açık roller: ${s.open.join(', ')}`).toEqual([])
    expect(s.service).toBe(true)
  })
  it('çağıran servis istemcisi kullanıyor ve kovayı sunucuda kuruyor', () => {
    expect(grepApp(/rpc\('check_rate_limit'/)).toEqual(['lib/rate-limit.ts'])
    const src = readFileSync(join(process.cwd(), 'lib/rate-limit.ts'), 'utf8')
    expect(src).toMatch(/createServiceClient\(\)/)
    expect(src).not.toMatch(/from '@\/lib\/supabase\/server'/)
    expect(src).toMatch(/`ip:\$\{await clientIp\(\)\}`/)
  })
})

describe('O-03 · verify_member_pin yalnız servis rolüne açık', () => {
  it('istemci rolleri kapalı', () => {
    const s = finalClientState('verify_member_pin')
    expect(s.open, `Açık roller: ${s.open.join(', ')}`).toEqual([])
    expect(s.service).toBe(true)
  })
  it('giriş eylemi servis istemcisiyle ve hız sınırından SONRA doğruluyor', () => {
    // Web ve mobil girişin ortak çekirdeği (F1, lib/auth/login-core.ts).
    expect(grepApp(/rpc\('verify_member_pin'/)).toEqual(['lib/auth/login-core.ts'])
    const src = readFileSync(join(process.cwd(), 'lib/auth/login-core.ts'), 'utf8')
    const fn = src.slice(src.indexOf('export async function memberPinLogin'))
    expect(fn).toMatch(/createServiceClient\(\)\.rpc\('verify_member_pin'/)
    expect(fn.indexOf("checkRateLimit('login'")).toBeLessThan(fn.indexOf("rpc('verify_member_pin'"))
  })
})

describe('O-04 · log_auth_event yalnız servis rolüne açık', () => {
  it('istemci rolleri kapalı', () => {
    const s = finalClientState('log_auth_event')
    expect(s.open, `Açık roller: ${s.open.join(', ')}`).toEqual([])
    expect(s.service).toBe(true)
  })
  it('yazan tek yer servis istemcisi ve bağlam istekten', () => {
    expect(grepApp(/rpc\('log_auth_event'/)).toEqual(['lib/auth-audit.ts'])
    const src = readFileSync(join(process.cwd(), 'lib/auth-audit.ts'), 'utf8')
    expect(src).toMatch(/const supabase = createServiceClient\(\)/)
    expect(src).toMatch(/p_ip: ctx\.ip/)
    expect(src).not.toMatch(/from '@\/lib\/supabase\/server'/)
  })
})
