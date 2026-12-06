import { describe, expect, it } from 'vitest'
import { applyPartnerDiscount, quote, withPartnerDiscount } from '@/lib/billing/pricing'
import { readRepo } from './helpers/repo'

// 180 (06.12.2026): partner koduyla gelen alanın İLK ödemesinde indirim.
const sql = readRepo('supabase/migrations/180_partner_discount_and_maturity.sql')

describe('partner indirimi', () => {
  it('tek yuvarlama: gross = list − round(list × oran)', () => {
    expect(applyPartnerDiscount(100_000, 0.1)).toEqual({ discountKurus: 10_000, grossKurus: 90_000 })
    // 333 × 0,1 = 33,3 → 33; 335 × 0,1 = 33,5 → 34 (PostgreSQL ROUND ile aynı yön)
    expect(applyPartnerDiscount(333, 0.1)).toEqual({ discountKurus: 33, grossKurus: 300 })
    expect(applyPartnerDiscount(335, 0.1)).toEqual({ discountKurus: 34, grossKurus: 301 })
    expect(applyPartnerDiscount(100_000, 0)).toEqual({ discountKurus: 0, grossKurus: 100_000 })
  })

  it('SQL aynı formülü kullanıyor', () => {
    expect(sql).toMatch(/v_discount := ROUND\(v_list \* \(v_partner ->> 'rate'\)::NUMERIC\)::BIGINT;/)
    expect(sql).toMatch(/v_gross := v_list - v_discount;/)
  })

  it('teklif indirimi süre/adet indirimli tutara uygular, birim fiyatı yeniden türetir', () => {
    const q = quote(10, 12)
    const d = withPartnerDiscount(q, { code: 'AHMET10', rate: 0.1 })
    expect(d.partnerDiscountKurus).toBe(Math.round(q.grossKurus * 0.1))
    expect(d.grossKurus).toBe(q.grossKurus - d.partnerDiscountKurus)
    expect(d.perStudentPerMonthKurus).toBe(Math.round(d.grossKurus / 120))
    expect(d.totalDiscountPercent).toBeGreaterThan(q.totalDiscountPercent)
  })

  it('indirim yoksa teklif aynen kalır', () => {
    const q = quote(3, 1)
    expect(withPartnerDiscount(q, null)).toEqual({ ...q, partnerDiscountKurus: 0 })
  })

  it('uygunluk: yalnız sahip, aktif partner, ilk ödeme', () => {
    const fn = sql.slice(sql.indexOf('FUNCTION public.workspace_partner_discount'), sql.indexOf('-- create_billing_order'))
    expect(fn).toMatch(/has_workspace_role\(p_workspace_id, ARRAY\['owner'\]\)/)
    expect(fn).toMatch(/p\.status = 'active'/)
    expect(fn).toMatch(/status = 'paid'/)
  })

  it('oran 0–%50 ile sınırlı', () => {
    expect(sql).toMatch(/CHECK \(customer_discount_rate >= 0 AND customer_discount_rate <= 0\.5\)/)
  })
})

describe('14 günlük hakediş', () => {
  it('yalnız sunucuya açık, ödenmiş ve 14 günü dolmuş siparişin komisyonunu onaylar', () => {
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.approve_matured_commissions\(\) TO service_role;/)
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.approve_matured_commissions\(\) FROM PUBLIC, anon, authenticated;/)
    expect(sql).toMatch(/INTERVAL '14 days'/)
  })

  it('ödendi işareti yalnız ödenebilir (approved) hakedişte', () => {
    const fn = sql.slice(sql.indexOf('FUNCTION public.admin_mark_commissions_paid'))
    expect(fn).toMatch(/WHERE partner_id = p_partner_id AND status = 'approved'/)
    expect(fn).not.toMatch(/status IN \('pending', 'approved'\)\s*\n\s*RETURNING/)
  })
})

describe('partner hakedişi cron bağlantısı', () => {
  it('olgunlaşma RPC\'sini yalnız gece cron\'u çağırır ve cron_runs\'a yazar', () => {
    const cron = readRepo('apps/web/app/api/cron/hatirlatmalar/route.ts')
    expect(cron).toContain('approveMaturedCommissions(supabase)')
    expect(cron).toContain("job: 'partner-hakedis'")
    expect(readRepo('apps/web/lib/billing/maturity.ts')).toContain("rpc('approve_matured_commissions')")
  })

  it('ödeme ekranındaki indirim, sipariş oluşturmanın kullandığı fonksiyondan gelir', () => {
    expect(readRepo('apps/web/lib/billing/partner-discount.ts')).toContain("rpc('workspace_partner_discount'")
    expect(readRepo('apps/web/app/kurulum/odeme/page.tsx')).toContain('loadPartnerDiscount')
    expect(readRepo('apps/web/app/(dashboard)/teacher/ayarlar/abonelik/page.tsx')).toContain('loadPartnerDiscount')
  })

  it('partner olmayan kullanıcı ana sayfaya atılmaz, başvuru sayfası görür', () => {
    const page = readRepo('apps/web/app/partner/page.tsx')
    expect(page).not.toMatch(/if \(!partner\) redirect\('\/'\)/)
    expect(page).toContain('Henüz partner değilsiniz')
  })
})

describe('partner QR kodu', () => {
  it('sunucuda SVG üretilir, istemciye paket inmez, innerHTML yok', () => {
    const qr = readRepo('apps/web/lib/qr.ts')
    expect(qr).toMatch(/^import 'server-only'/)
    expect(qr).toContain("type: 'svg'")
    const page = readRepo('apps/web/app/partner/page.tsx')
    expect(page).toContain('qrDataUri(partnerLink)')
    expect(page).not.toContain('dangerouslySetInnerHTML')
  })
})
