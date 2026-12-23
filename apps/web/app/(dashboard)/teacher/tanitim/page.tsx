import type { Metadata } from 'next'
import { Megaphone } from 'lucide-react'
import { EmptyState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Section } from '@/components/shared/section'
import { createClient } from '@/lib/supabase/server'
import { getTeacherContext } from '@/lib/workspace'
import { absoluteUrl } from '@/lib/brand'
import { loadLeads, loadOwnCoachPage } from '@/lib/coach-page'
import { CoachPageForm } from './coach-page-form'
import { LeadList } from './lead-list'

export const metadata: Metadata = { title: 'Tanıtım sayfam' }

export default async function CoachPageSettings() {
  const { profile, workspaceId } = await getTeacherContext()
  const db = await createClient()
  const { available, page } = await loadOwnCoachPage(db, { workspaceId, profileId: profile.id as string })
  const leads = page ? await loadLeads(db) : []

  return (
    <div className="mx-auto max-w-6xl space-y-8 p-6 md:p-8">
      <PageHeader title="Tanıtım sayfam" subtitle="Veliler sizi buradan tanır ve ön görüşme ister" />
      {available ? (
        <>
          {page && (
            <Section title="Ön görüşme istekleri" variant="card">
              <LeadList leads={leads} />
            </Section>
          )}
          <CoachPageForm
            page={page ?? { slug: '', displayName: profile.full_name ?? '', headline: '', about: '', tags: [], city: '', online: true, published: false }}
            baseUrl={absoluteUrl('/koc/')}
          />
        </>
      ) : (
        <EmptyState icon={Megaphone} title="Bu bölüm henüz açılmadı" description="Kısa süre sonra kullanıma açılacak." />
      )}
    </div>
  )
}
