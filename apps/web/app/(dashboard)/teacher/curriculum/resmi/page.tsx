import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { getTeacherContext } from '@/lib/workspace'
import { loadCurriculumCatalog } from '@/lib/curriculum-catalog'
import type { CurriculumNode } from '@iz/shared/curriculum-catalog'
import { OfficialLinksClient, type ScopeRow } from './links-client'

export const metadata: Metadata = { title: 'Resmî müfredat bağları' }
export const dynamic = 'force-dynamic'

// KONULARIM ↔ RESMÎ MÜFREDAT (188). Öğretmenin konuları silinmez; her biri
// bir ya da birkaç öğrenme çıktısına (ya da yalnız temaya) bağlanır.
// Örnek: "Üçgenin Yardımcı Elemanları ve Alan" → MAT.10.1.2 + MAT.10.1.3.
export default async function OfficialCurriculumLinksPage() {
  const { supabase, workspaceId } = await getTeacherContext()
  const db = supabase as unknown as SupabaseClient
  const [catalog, scopesRes, linksRes] = await Promise.all([
    loadCurriculumCatalog(db),
    db
      .from('academic_scopes')
      .select('id, name, curriculum_course_id, topics(id, name, sort_order, active)')
      .eq('workspace_id', workspaceId)
      .eq('active', true)
      .order('sort_order'),
    db.from('topic_curriculum_links').select('topic_id, theme_id, outcome_id').eq('workspace_id', workspaceId),
  ])
  const ready = catalog.available && !scopesRes.error && !linksRes.error

  const links = new Map<string, CurriculumNode[]>()
  for (const l of (linksRes.data ?? []) as { topic_id: string; theme_id: string; outcome_id: string | null }[]) {
    links.set(l.topic_id, [...(links.get(l.topic_id) ?? []), { themeId: l.theme_id, outcomeId: l.outcome_id }])
  }
  type Row = { id: string; name: string; curriculum_course_id: string | null; topics: { id: string; name: string; sort_order: number; active: boolean }[] }
  const scopes: ScopeRow[] = ((scopesRes.data ?? []) as Row[]).map(s => ({
    id: s.id,
    name: s.name,
    courseId: s.curriculum_course_id,
    topics: (s.topics ?? [])
      .filter(t => t.active)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map(t => ({ id: t.id, name: t.name, nodes: links.get(t.id) ?? [] })),
  }))

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6 md:p-8">
      <PageHeader
        title="Resmî müfredat bağları"
        subtitle="Kendi konularınızı TYMM öğrenme çıktılarına bağlayın. Konu adlarınız ve şablonlarınız değişmez."
        action={
          <Button variant="outline" size="sm" render={<Link href="/teacher/curriculum" />}>
            <ArrowLeft className="size-3.5" />
            Şablonlar
          </Button>
        }
      />
      {!ready ? (
        <p className="rounded-lg border bg-card p-5 text-sm text-muted-foreground">
          Resmî müfredat henüz hazır değil (186–188 numaralı migration&apos;lar uygulanmamış olabilir).
        </p>
      ) : catalog.courses.length === 0 ? (
        <p className="rounded-lg border bg-card p-5 text-sm text-muted-foreground">Henüz resmî müfredat girilmemiş.</p>
      ) : (
        <OfficialLinksClient scopes={scopes} courses={catalog.courses} />
      )}
    </div>
  )
}
