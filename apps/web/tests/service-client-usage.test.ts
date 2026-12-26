import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// SERVİS İSTEMCİSİ KULLANIM BEKÇİSİ (Denetim 2026-11).
//
// createServiceClient RLS'i tamamen atlar. Kuralları
// lib/supabase/service.ts başlığında; bu test, onu kullanan dosyaların
// bilinçli bir listede kalmasını sağlar. Yeni bir kullanım ancak buraya
// gerekçesiyle eklenince geçer.
const IZINLI: Record<string, string> = {
  'app/api/billing/callback/route.ts': 'ödeme callback\'i (oturumsuz, imzalı)',
  'app/api/cron/hatirlatmalar/route.ts': 'CRON_SECRET korumalı iş',
  'app/api/cron/purge-auth-events/route.ts': 'CRON_SECRET korumalı iş',
  'app/api/m/route.ts': 'oturumsuz pazarlama olayı',
  'app/bildirim-iptal/actions.ts': 'veli haftalık özetini kapatma (182): oturumsuz, HMAC imzalı bağlantı; yalnız kendi tercih satırı',
  'app/api/push/dispatch/route.ts': 'PUSH_DISPATCH_SECRET korumalı bildirim gönderimi (171 pg_cron); kuyruk yalnız servis rolüne açık',
  'lib/billing/revenuecat.ts': 'mağaza aboneliği eşitleme (204): imzalı bildirim ya da sahibi doğrulanmış mobil uç; tek yazma apply_store_subscription',
  'lib/email.ts': 'e-posta günlüğü',
  'lib/member-logins-core.ts': 'İSTİSNA 2: hesabı PIN girişine çevirme (web eylemleri ve /api/mobile/member-logins ortak)',
  'lib/rate-limit.ts': 'İSTİSNA 3: hız sınırı (O-02)',
  'app/koc/[slug]/actions.ts': 'İSTİSNA 3: oturumsuz ön görüşme isteği (203); tek RPC, hız sınırından sonra',
  'lib/auth/login-core.ts': 'İSTİSNA 3: PIN doğrulama (O-03), web ve mobil girişin ortak çekirdeği',
  'lib/auth-audit.ts': 'İSTİSNA 3: giriş olayı kaydı (O-04)',
}

function filesUsingServiceClient(): string[] {
  const hits: string[] = []
  const walk = (dir: string) => {
    for (const ent of readdirSync(join(process.cwd(), dir), { withFileTypes: true })) {
      const rel = `${dir}/${ent.name}`
      if (ent.isDirectory()) {
        if (ent.name === 'node_modules' || ent.name.startsWith('.')) continue
        walk(rel)
      } else if (/\.(ts|tsx)$/.test(ent.name) && rel !== 'lib/supabase/service.ts') {
        if (/createServiceClient/.test(readFileSync(join(process.cwd(), rel), 'utf8'))) hits.push(rel)
      }
    }
  }
  walk('app')
  walk('lib')
  walk('components')
  return hits.sort()
}

describe('servis istemcisi yalnız izinli dosyalarda', () => {
  it('liste ile kullanım birebir aynı', () => {
    expect(filesUsingServiceClient()).toEqual(Object.keys(IZINLI).sort())
  })
  it('istemci bileşenine sızmıyor', () => {
    for (const f of Object.keys(IZINLI)) {
      const src = readFileSync(join(process.cwd(), f), 'utf8')
      expect(src.startsWith("'use client'"), f).toBe(false)
    }
    expect(readFileSync(join(process.cwd(), 'lib/supabase/service.ts'), 'utf8')).toMatch(/import 'server-only'/)
  })
})
