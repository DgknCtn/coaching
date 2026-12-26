import { describe, expect, it } from 'vitest'
import { DEFAULT_PACKAGES } from '@iz/shared/license-packages'
import { quote } from '@/lib/billing/pricing'
import { readRepo } from './helpers/repo'

// Paket fiyatı iki yerde yazılı: SQL (ödenecek tutar) ve DEFAULT_PACKAGES
// (tablo okunamazsa gösterilen). Ayrışırsa müşteri gördüğünden başka öder.
const sql = readRepo('supabase/migrations/204_packages_and_store_subscriptions.sql')

describe('paket fiyatları SQL ile aynı', () => {
  it('varsayılan paketler migration değerleriyle aynı', () => {
    const block = /PARITY-BEGIN packages\r?\n([\s\S]*?)-- PARITY-END packages/.exec(sql)![1]
    const rows = [...block.matchAll(/(\d+):(\d+):(\d+)/g)].map(m => m.slice(1).map(Number))
    expect(rows).toEqual(DEFAULT_PACKAGES.map(p => [p.studentLimit, p.monthlyKurus, p.yearlyKurus]))
  })
  it('geçiş anında 5/10/20 öğrencinin fiyatı eskisiyle aynı', () => {
    for (const p of DEFAULT_PACKAGES) {
      expect(p.monthlyKurus).toBe(quote(p.studentLimit, 1).grossKurus)
      expect(p.yearlyKurus).toBe(quote(p.studentLimit, 12).grossKurus)
    }
  })
  it('sipariş tutarı paket tablosundan gelir', () => {
    const body = sql.slice(sql.indexOf('FUNCTION public.create_billing_order('))
    expect(body.slice(0, body.indexOf('$fn$;'))).toContain('public.package_price_kurus(p_student_count, p_months)')
  })
})
