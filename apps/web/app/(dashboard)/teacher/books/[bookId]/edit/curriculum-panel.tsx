'use client'

import { useMemo, useState, useTransition } from 'react'
import { AlertTriangle, GraduationCap, Loader2, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { nodeLabel, type CurriculumCourse, type CurriculumNode } from '@iz/shared/curriculum-catalog'
import type { BookCoverage } from '@iz/shared/curriculum-coverage'
import { suggestNodeForSection } from '@iz/shared/curriculum-match'
import { setSectionCurriculumAction } from '../actions'
import { PageRangeMapper, type SavedRange } from './page-range-mapper'

// RESMÎ MÜFREDAT PANELİ (187). Her bölüm / sayfa aralığı bir öğrenme
// çıktısına ya da yalnız temaya (karma, tekrar) bağlanır. Kitabın kendi
// bölüm adları DEĞİŞMEZ; bağ onların arkasında durur. Eşlenmemiş sayfa
// uyarılır, kayıt engellenmez.

export interface PanelSection {
  id: string
  title: string
  depth: 0 | 1
  pages: string
  node: CurriculumNode | null
  /** Kendi bağı yok, üst bölümden miras alıyor. */
  inherited: boolean
}

const key = (n: CurriculumNode | null) => (n ? (n.outcomeId ? `o:${n.themeId}:${n.outcomeId}` : `t:${n.themeId}`) : '')
function parseKey(k: string): CurriculumNode | null {
  if (!k) return null
  const [kind, themeId, outcomeId] = k.split(':')
  return kind === 'o' ? { themeId, outcomeId } : { themeId, outcomeId: null }
}

export function CurriculumPanel({
  bookId,
  courses,
  matchedCourseId,
  sections,
  coverage,
  pageMode = false,
  savedRanges = [],
  pageBounds = null,
}: {
  bookId: string
  courses: CurriculumCourse[]
  matchedCourseId: string | null
  sections: PanelSection[]
  coverage: BookCoverage
  /** Sayfa takipli kitap: sayfa aralığıyla eşleme açılır (190). */
  pageMode?: boolean
  savedRanges?: SavedRange[]
  pageBounds?: { first: number; last: number } | null
}) {
  const [courseId, setCourseId] = useState(matchedCourseId ?? '')
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [, start] = useTransition()
  const course = courses.find(c => c.id === courseId) ?? null

  const suggestions = useMemo(() => {
    const m = new Map<string, CurriculumNode>()
    if (!course) return m
    for (const s of sections) {
      if (s.node) continue
      const n = suggestNodeForSection(s.title, course.themes)
      if (n) m.set(s.id, n)
    }
    return m
  }, [course, sections])

  function save(sectionId: string, node: CurriculumNode | null, source: 'manual' | 'suggest' = 'manual') {
    setPendingId(sectionId)
    start(async () => {
      const r = await setSectionCurriculumAction(bookId, sectionId, node, source)
      setPendingId(null)
      if (r?.error) toast.error(r.error)
    })
  }

  const labelOf = (n: CurriculumNode) => {
    for (const c of courses) {
      const t = c.themes.find(x => x.id === n.themeId)
      if (t) return nodeLabel(t, n.outcomeId ? (t.outcomes.find(o => o.id === n.outcomeId) ?? null) : null)
    }
    return 'Katalogda yok'
  }

  return (
    <section className="mt-8 space-y-4 rounded-lg border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <GraduationCap className="size-4" aria-hidden />
            Resmî müfredat
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Sayfa aralıklarını öğrenme çıktısına bağlayın; karma test ve tekrar sayfalarını temaya. Ödev yine kitaptaki adıyla verilir.
          </p>
        </div>
        <div className="w-56">
          <NativeSelect aria-label="Resmî ders" value={courseId} onChange={e => setCourseId(e.target.value)}>
            <option value="">Ders seçin</option>
            {courses.map(c => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>

      {coverage.totalUnits > 0 && (
        <div
          className={
            coverage.unmappedUnits > 0
              ? 'flex items-start gap-2 rounded-md border border-warning-border bg-warning-subtle p-3 text-sm text-warning-foreground'
              : 'rounded-md border border-success-border bg-success-subtle p-3 text-sm text-success-foreground'
          }
        >
          {coverage.unmappedUnits > 0 && <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
          <span>
            Birimlerin %{coverage.percent} kadarı müfredata bağlı ({coverage.outcomeUnits} öğrenme çıktısında,{' '}
            {coverage.themeOnlyUnits} yalnız temada).
            {coverage.unmappedUnits > 0 &&
              ` Eşlenmemiş: ${coverage.unmappedUnits}${coverage.unmappedPages ? ` (sf. ${coverage.unmappedPages})` : ''}.`}
          </span>
        </div>
      )}

      {!course ? (
        <p className="text-sm text-muted-foreground">
          {courses.length === 0
            ? 'Henüz resmî müfredat girilmemiş.'
            : 'Kitabın branş ve düzeyiyle eşleşen ders bulunamadı; yukarıdan seçin.'}
        </p>
      ) : (
        <>
        {pageMode && <PageRangeMapper key={course.id} bookId={bookId} themes={course.themes} saved={savedRanges} pageBounds={pageBounds} />}
        {pageMode && <p className="pt-2 text-xs font-medium text-muted-foreground">Ya da bölüm bölüm bağlayın (sayfa aralığı olmayan sayfalar için geçerli):</p>}
        <ul className="divide-y">
          {sections.map(s => {
            const suggestion = suggestions.get(s.id)
            return (
              <li key={s.id} className={s.depth === 1 ? 'py-2 pl-6' : 'py-2'}>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{s.title}</p>
                    {s.pages && <p className="text-xs text-muted-foreground">sf. {s.pages}</p>}
                  </div>
                  <div className="flex w-full items-center gap-2 sm:w-80">
                    <NativeSelect
                      aria-label={`${s.title} müfredat bağı`}
                      value={s.inherited ? '' : key(s.node)}
                      disabled={pendingId === s.id}
                      onChange={e => save(s.id, parseKey(e.target.value))}
                    >
                      <option value="">{s.inherited && s.node ? `Üst bölümden: ${labelOf(s.node)}` : 'Eşlenmedi'}</option>
                      {course.themes.map(t => (
                        <optgroup key={t.id} label={`${t.ord}. Tema: ${t.name}`}>
                          <option value={`t:${t.id}`}>{nodeLabel(t, null)}</option>
                          {t.outcomes.map(o => (
                            <option key={o.id} value={`o:${t.id}:${o.id}`}>
                              {nodeLabel(t, o)}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </NativeSelect>
                    {pendingId === s.id && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />}
                  </div>
                </div>
                {suggestion && (
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Sparkles className="size-3" aria-hidden />
                    Öneri: {labelOf(suggestion)}
                    <Button type="button" size="xs" variant="outline" onClick={() => save(s.id, suggestion, 'suggest')}>
                      Uygula
                    </Button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
        </>
      )}
    </section>
  )
}
