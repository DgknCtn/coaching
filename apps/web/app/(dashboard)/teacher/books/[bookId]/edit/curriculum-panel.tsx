'use client'

import { useMemo, useState, useTransition } from 'react'
import { AlertTriangle, ChevronDown, GraduationCap, Loader2, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { nodeLabel, type CurriculumCourse, type CurriculumNode } from '@iz/shared/curriculum-catalog'
import type { BookCoverage } from '@iz/shared/curriculum-coverage'
import { suggestNodeForSection } from '@iz/shared/curriculum-match'
import { setSectionCurriculumAction } from '../actions'
import { PageRangeMapper, type SavedRange } from './page-range-mapper'
import { formatPercent } from '@/lib/format'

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

  // Önerilerin hepsi tek seferde (bölüm adında "T1 |B1·" gibi tema
  // numarası taşıyan kitaplarda bütün kitap bir tıkla bağlanır).
  const [applyingAll, setApplyingAll] = useState(false)
  function applyAll() {
    setApplyingAll(true)
    start(async () => {
      let failed = 0
      for (const [sectionId, node] of suggestions) {
        const r = await setSectionCurriculumAction(bookId, sectionId, node, 'suggest')
        if (r?.error) failed++
      }
      setApplyingAll(false)
      if (failed) toast.error(`${failed} bölüm kaydedilemedi.`)
      else toast.success(`${suggestions.size} bölüm bağlandı. Kontrol edip gerekirse tek tek değiştirin.`)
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
    <section id="resmi" className="scroll-mt-20 space-y-4 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-xl">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <GraduationCap className="size-4 text-primary" aria-hidden />
            Resmî müfredat (MEB)
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Kitabın sayfalarını temaya ve öğrenme çıktısına bağlayın. Okul sınavının sonucu bu bağla, sınava kadar yapılan çalışmanın yanında okunur.
            Ödev yine kitaptaki adıyla verilir.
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

      {coverage.percent !== null && (
        <div
          className={
            coverage.unmappedUnits > 0
              ? 'flex items-start gap-2 rounded-md border border-warning-border bg-warning-subtle p-3 text-sm text-warning-foreground'
              : 'rounded-md border border-success-border bg-success-subtle p-3 text-sm text-success-foreground'
          }
        >
          {coverage.unmappedUnits > 0 && <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
          <span>
            Birimlerin {formatPercent(coverage.percent)} kadarı müfredata bağlı ({coverage.outcomeUnits} öğrenme çıktısında,{' '}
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
        {suggestions.size > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-primary/25 bg-primary/5 px-4 py-3 text-sm">
            <Sparkles className="size-4 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              {suggestions.size} bölüm için öneri var (bölüm adındaki tema numarasından ya da adın benzerliğinden).
            </span>
            <Button type="button" size="sm" disabled={applyingAll} onClick={applyAll}>
              {applyingAll && <Loader2 className="animate-spin" />}
              Önerilerin hepsini uygula
            </Button>
          </div>
        )}
        {pageMode && <PageRangeMapper key={course.id} bookId={bookId} themes={course.themes} saved={savedRanges} pageBounds={pageBounds} />}
        {/* Sayfa kitabında önerilen yol sayfa aralığı; bölüm bölüm bağ
            yalnız aralığa girmeyen sayfalar için geçerli, bu yüzden kapalı
            başlar. Test kitabında tek yol bu, açık gelir. */}
        <details open={!pageMode} className="group/sec rounded-lg border">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
            <span>
              {pageMode ? 'Bölüm bölüm bağla' : 'Bölümleri bağla'}
              <span className="block text-xs font-normal text-muted-foreground">
                {pageMode ? 'Sayfa aralığına girmeyen sayfalar bölümün bağını alır; alt bölüm, üst bölümün bağını miras alır.' : 'Alt bölüm, kendi bağı yoksa üst bölümün bağını alır.'}
              </span>
            </span>
            <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open/sec:rotate-180" aria-hidden />
          </summary>
        <ul className="divide-y border-t px-4">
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
        </details>
        </>
      )}
    </section>
  )
}
