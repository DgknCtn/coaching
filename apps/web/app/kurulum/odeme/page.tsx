import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getTeacherContext } from '@/lib/workspace'
import { LicenseStep } from './license-step'
import { loadPartnerDiscount } from '@/lib/billing/partner-discount'
import { loadPricingConfig } from '@/lib/billing/pricing-config'
import { packageChoice } from '@/lib/billing/package-choice'
import { loadPackages } from '@/lib/billing/packages'

export const metadata: Metadata = { title: 'Planınızı seçin' }

// Zaten lisansı olan kullanıcı buraya düşmemeli: kayıttan sonraki
// yönlendirme sabit olduğu için tarayıcı geri tuşu ya da yer imi bu
// sayfayı tekrar açabilir.

export default async function LicenseSetupPage({ searchParams }: { searchParams: Promise<{ paket?: string; ay?: string }> }) {
  const initial = packageChoice(await searchParams)
  const { supabase, workspaceId } = await getTeacherContext()

  const { data: existing } = await supabase
    .from('workspace_licenses')
    .select('id')
    .eq('workspace_id', workspaceId)
    .eq('status', 'active')
    .maybeSingle()

  if (existing) redirect('/teacher/ayarlar/abonelik')

  const [partnerDiscount, pricing, packages] = await Promise.all([
    loadPartnerDiscount(supabase, workspaceId),
    loadPricingConfig(),
    loadPackages(),
  ])
  return <LicenseStep partnerDiscount={partnerDiscount} pricing={pricing} packages={packages} initial={initial} />
}
