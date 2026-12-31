import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { getTeacherContext } from '@/lib/workspace'
import { loadCurriculumCatalog } from '@/lib/curriculum-catalog'
import { schoolYearOf } from '@iz/shared/exam-slots'
import { todayDateString } from '@iz/shared/homework-status'
import { loadExamDistributions } from '@iz/shared/loaders/exam-distributions'
import { DistributionsClient } from './distributions-client'

export const metadata: Metadata = { title: 'Sınav konu dağılımları' }
export const dynamic = 'force-dynamic'

// SINAV KONU DAĞILIMLARI (Revize 5.0 · madde 1): hangi konudan kaç soru.
// Öğrenciden bağımsız; eski yıllar silinmez, yılıyla durur.
export default async function ExamDistributionsPage() {
  const { supabase, workspaceId } = await getTeacherContext()
  const db = supabase as unknown as SupabaseClient
  const [catalog, { available, distributions }, scopesRes] = await Promise.all([
    loadCurriculumCatalog(db),
    loadExamDistributions(db, { includeInactive: true }),
    db.from('academic_scopes').select('name, topics(id, name, sort_order, active)').eq('workspace_id', workspaceId).eq('active', true).order('sort_order'),
  ])
  const scopes = ((scopesRes.data ?? []) as { name: string; topics: { id: string; name: string; sort_order: number; active: boolean }[] }[]).map(s => ({
    name: s.name,
    topics: (s.topics ?? []).filter(t => t.active).sort((a, b) => a.sort_order - b.sort_order).map(t => ({ id: t.id, name: t.name })),
  }))
  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6 md:p-8">
      <PageHeader
        title="Sınav konu dağılımları"
        subtitle="Hangi konudan kaç soru çıkacağı. Öğrenciye sınav eklerken buradan seçilir; burada yapılan değişiklik kayıtlı sınavları değiştirmez."
        action={
          <Button variant="outline" size="sm" render={<Link href="/teacher/curriculum" />}>
            <ArrowLeft className="size-3.5" />
            Şablonlar
          </Button>
        }
      />
      {available ? (
        <DistributionsClient distributions={distributions} courses={catalog.available ? catalog.courses : []} scopes={scopes} currentYear={schoolYearOf(todayDateString())} />
      ) : (
        <p className="rounded-lg border bg-card p-5 text-sm text-muted-foreground">Bu sayfa için 207 numaralı güncelleme gerekiyor.</p>
      )}
    </div>
  )
}
