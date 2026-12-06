import type { Metadata } from 'next'
import type { SupabaseClient } from '@supabase/supabase-js'
import { PageHeader } from '@/components/shared/page-header'
import { createClient } from '@/lib/supabase/server'
import { DEFAULT_PRICING } from '@/lib/billing/pricing'
import { parsePricingRow } from '@/lib/billing/pricing-config'
import { formatRelativeTr } from '@/lib/format'
import { PricingEditor } from './pricing-editor'

export const metadata: Metadata = { title: 'Fiyatlar' }
export const dynamic = 'force-dynamic'

// FİYATLAR (185). Önbelleksiz okunur: yönetici kaydettiği değeri hemen
// görmeli. Tablo yoksa (185 uygulanmamış) düzenleme kapalı.
export default async function AdminPricingPage() {
  const supabase = (await createClient()) as unknown as SupabaseClient
  const { data, error } = await supabase
    .from('pricing_config')
    .select('base_per_student_month_kurus, duration_discounts, volume_tiers, updated_at')
    .eq('id', 1)
    .maybeSingle()
  const config = data ? parsePricingRow(data) : null

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6 md:p-8">
      <PageHeader
        title="Fiyatlar"
        subtitle={
          config && data?.updated_at
            ? `Son değişiklik ${formatRelativeTr(data.updated_at as string)}. Geçmiş siparişler etkilenmez.`
            : 'Taban fiyat, süre ve adet indirimleri. Geçmiş siparişler etkilenmez.'
        }
      />
      {error || !config ? (
        <p className="rounded-lg border bg-card p-5 text-sm text-muted-foreground">
          Fiyat tablosu okunamadı. 185 numaralı migration uygulanmamış olabilir; uygulanana kadar fiyatlar koddaki
          varsayılanla ({DEFAULT_PRICING.basePerStudentMonthKurus / 100} ₺ / öğrenci / ay) çalışır.
        </p>
      ) : (
        <PricingEditor initial={config} />
      )}
    </div>
  )
}
