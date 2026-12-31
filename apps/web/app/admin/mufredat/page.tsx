import type { Metadata } from 'next'
import type { SupabaseClient } from '@supabase/supabase-js'
import { PageHeader } from '@/components/shared/page-header'
import { createClient } from '@/lib/supabase/server'
import { loadCurriculumCatalog } from '@/lib/curriculum-catalog'
import { sourceLabel, totalQuestions } from '@iz/shared/exam-distribution'
import { loadExamDistributions } from '@iz/shared/loaders/exam-distributions'
import { CurriculumEditor } from './curriculum-editor'
import { DistributionImport } from './distribution-import'

export const metadata: Metadata = { title: 'Müfredat' }
export const dynamic = 'force-dynamic'

// RESMÎ MÜFREDAT (186): ders → tema → öğrenme çıktısı. Kaynak
// tymm.meb.gov.tr; bağlantıdan alınır ya da yapıştırılır, önizlenir,
// gerekçeyle kaydedilir. Kitap sayfaları ve sınav sonuçları bu katalog üzerinden
// okunur.
export default async function AdminCurriculumPage() {
  const supabase = (await createClient()) as unknown as SupabaseClient
  const [catalog, { available, distributions }] = await Promise.all([
    loadCurriculumCatalog(supabase),
    loadExamDistributions(supabase, { platformOnly: true }),
  ])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Müfredat"
        subtitle="Resmî TYMM temaları ve öğrenme çıktıları. Kitap sayfaları ve sınav sonuçları bu katalog üzerinden okunur; kaldırılan tema ve çıktılar silinmez, pasife alınır."
      />
      {catalog.available ? (
        <CurriculumEditor courses={catalog.courses} />
      ) : (
        <p className="rounded-lg border bg-card p-5 text-sm text-muted-foreground">
          Müfredat kataloğu okunamadı. 186 numaralı migration uygulanmamış olabilir.
        </p>
      )}
      {catalog.available && (
        <DistributionImport
          current={distributions.map(d => ({ id: d.id, name: d.name, questions: totalQuestions(d.rows), source: sourceLabel(d) }))}
          available={available}
          knownCodes={catalog.courses.flatMap(c => c.themes.flatMap(t => t.outcomes.map(o => o.code)))}
        />
      )}
    </div>
  )
}
