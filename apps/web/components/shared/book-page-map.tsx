'use client'

// Sayfa takipli kitapların Kitap Haritası (R4 §4).
//
// Neden ayrı bir görünüm: sayfa modelinde birim tek bir fiziksel sayfadır
// (022), yani 400 sayfalık bir kitap 400 hücre demek olurdu. R4 §4 bunun
// yerine bölüm bazlı bir tablo istiyor — bölüm satırı gerektiğinde açılıp
// aralık verilir:
//
//   Bölüm    | Kapsam   | Tamamlanan   | Ödevde/Onay | Kalan          | %
//   Üçgenler | sf. 1-56 | 1-36, 42-48  | –           | 37-41, 49-56   | %77
//
// Durum türetmesi ve yüzde hesabı burada YAPILMAZ: lib/homework-status.ts
// ve lib/plan-scope.ts'ten gelir. Bu dosya yalnız sunum katmanıdır.

import { useMemo, useState } from 'react'
import { ChevronDown, Lightbulb, Plus, Video } from 'lucide-react'
import type { BookMapBook, BookMapSection } from '@/lib/book-map'
import { isSelectableState, type BookMapMode } from '@/lib/book-map'
import { SECTION_SELECT_OPTIONS, describeAssignEligibility, filterApplicable, selectByState } from '@/lib/bulk-actions'
import { hasActiveSignal, signalLabel } from '@/lib/curriculum-signal'
import { isSectionInTarget } from '@/lib/plan-scope'
import { Circle } from 'lucide-react'
import { sectionPageProgress, sectionScopeLabel } from '@/lib/plan-scope'
import { formatRanges, parseRanges, pagesFromRanges } from '@/lib/page-ranges'
import { formatTestRange, formatPageAndTestRange } from '@/lib/book-structure'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ProgressBar } from '@/components/shared/progress-bar'
import { SectionRowMenu } from '@/components/shared/section-row-menu'
import { cn } from '@/lib/utils'
import { selectedInSection } from '@/lib/section-selection'
import { formatPercent } from '@/lib/format'

interface Props {
  book: BookMapBook
  selectedTestIds?: Set<string>
  /** R7: haftalık plan sepetine alınmış sayfalar. Seçimden ayrı kavram. */
  basketTestIds?: Set<string>
  /** Aralıktan gelen birimleri toplu ekler/çıkarır (BookMapGrid ile aynı imza). */
  onToggleSection?: (bookId: string, testIds: string[]) => void
  /**
   * Ödev akışı (26.11.2026) §3: aralığı doğrudan ödev sepetine koyar.
   * Verilmezse (kitap detayı) düğme çizilmez; yalnız "Seç" kalır.
   */
  onAddToHomework?: (bookId: string, testIds: string[]) => void
  readOnly?: boolean
  /** plan (varsayılan) | manage — R6-03 yönetim modu. */
  mode?: BookMapMode
  /** Bölüm satırı menüsü; verilmezse çizilmez (öğrenci/veli geçmez). */
  studentId?: string
  keepActiveTopicIds?: Set<string>
}

const EMPTY_SELECTION: Set<string> = new Set()

export function BookPageMap({
  book,
  selectedTestIds = EMPTY_SELECTION,
  basketTestIds,
  onToggleSection,
  onAddToHomework,
  readOnly = false,
  mode = 'plan',
  studentId,
  keepActiveTopicIds,
}: Props) {
  const [openSectionId, setOpenSectionId] = useState<string | null>(null)

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b px-4 py-3">
        <h2 className="text-sm font-semibold">Kitap Haritası</h2>
        <p className="text-xs text-muted-foreground">
          Yüzde yalnız onaylanmış benzersiz sayfalar üzerinden hesaplanır.
        </p>
      </div>

      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th scope="col" className="border-b px-4 py-2.5 text-left font-medium">Bölüm</th>
              <th scope="col" className="border-b px-3 py-2.5 text-left font-medium">Kapsam</th>
              <th scope="col" className="border-b px-3 py-2.5 text-left font-medium">Tamamlanan</th>
              <th scope="col" className="border-b px-3 py-2.5 text-left font-medium">Ödevde / Onay</th>
              <th scope="col" className="border-b px-3 py-2.5 text-left font-medium">Kalan</th>
              <th scope="col" className="border-b px-3 py-2.5 text-right font-medium">%</th>
            </tr>
          </thead>
          <tbody>
            {book.sections.map((section, sectionIndex) => (
              <SectionRow
                key={section.id}
                book={book}
                section={section}
                // R7-02 §6.4: parça değiştiğinde ayırıcı başlık. Sayfa bazlı
                // kaynakta bu bağlam kritiktir: aynı sayfa numarası farklı
                // fasiküllerde tekrar edebilir (§1.4).
                startsNewPart={
                  !!section.partTitle &&
                  section.partTitle !== (book.sections[sectionIndex - 1]?.partTitle ?? null)
                }
                // R7-03: Bölüm ayırıcısı. Sayfa bazlı kaynaklarda alt bölüm
                // ihtiyacı en az test kitaplarındaki kadar gerçek (MÖF gibi
                // 150 sayfalık fasiküllerde), bu yüzden aynı desen burada da.
                startsNewParent={
                  !!section.parentTitle &&
                  (section.parentTitle !== (book.sections[sectionIndex - 1]?.parentTitle ?? null) ||
                    (!!section.partTitle &&
                      section.partTitle !==
                        (book.sections[sectionIndex - 1]?.partTitle ?? null)))
                }
                open={openSectionId === section.id}
                onOpenChange={(open) => setOpenSectionId(open ? section.id : null)}
                selectedTestIds={selectedTestIds}
                basketTestIds={basketTestIds}
                onToggleSection={onToggleSection}
                onAddToHomework={onAddToHomework}
                readOnly={readOnly}
                mode={mode}
                studentId={studentId}
                keepActiveTopicIds={keepActiveTopicIds}
              />
            ))}
          </tbody>
        </table>
      </div>

      {!readOnly && (
        <div className="flex items-start gap-2 border-t bg-muted/40 px-4 py-2.5">
          <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
          <p className="text-xs text-muted-foreground">
            İpucu: Bir bölümü açıp <span className="font-medium">1-36, 42-48</span> gibi birden
            fazla aralık girebilirsiniz. Zaten tamamlanmış veya ödevde olan sayfalar plana
            eklenmez.
          </p>
        </div>
      )}
    </div>
  )
}

function SectionRow({
  book,
  section,
  open,
  onOpenChange,
  selectedTestIds,
  basketTestIds,
  onToggleSection,
  onAddToHomework,
  readOnly,
  mode,
  startsNewPart,
  startsNewParent,
  studentId,
  keepActiveTopicIds,
}: {
  book: BookMapBook
  section: BookMapSection
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedTestIds: Set<string>
  basketTestIds?: Set<string>
  onToggleSection?: (bookId: string, testIds: string[]) => void
  onAddToHomework?: (bookId: string, testIds: string[]) => void
  readOnly: boolean
  mode: BookMapMode
  /** R7-02 §6.4: bu bölüm yeni bir Parça'nın ilki mi? */
  startsNewPart?: boolean
  /** R7-03: bu alt bölüm yeni bir Bölüm'ün ilki mi? */
  startsNewParent?: boolean
  studentId?: string
  keepActiveTopicIds?: Set<string>
}) {
  const progress = useMemo(() => sectionPageProgress(section), [section])

  // Sinyal salt görseldir; seçim, kapsam veya ödev davranışını etkilemez.
  const signalActive = hasActiveSignal(section.curriculumStatus)
  const signalText = signalLabel(section.curriculumStatus)
  const outOfScope = !isSectionInTarget(section, book.target)
  // R7-03: alt bölüm kullanılan kaynaklarda basılı aralık; kullanılmayanda null.
  const testRange = formatTestRange(section.testStart, section.testEnd)

  // R7-03 REVİZE: sayfa ile takip edilen kaynaklarda test aralığı YALNIZ
  // BİLGİDİR ve Kapsam sütununda "sf. 1-22 · Test 1-6" olarak gösterilir.
  // Meta satırında AYRICA göstermek aynı bilgiyi iki yere koymak olurdu.
  //
  // Test kitaplarında hiçbir şey değişmiyor: aralık meta satırında kalır,
  // Kapsam sütunu sayfa kitabına özgüdür.
  const isPageBook = book.trackingMode === 'page'
  const metaTestRange = isPageBook ? null : testRange

  const selectedCount = section.tests.filter((t) => selectedTestIds.has(t.id)).length
  // R7: sepet seçimden ayrı sayılır — "8 sayfa seçili · 12 sayfa planda".
  const basketCount = basketTestIds
    ? section.tests.filter((t) => basketTestIds.has(t.id)).length
    : 0
  const scope = isPageBook
    ? formatPageAndTestRange(
        section.pageStart,
        section.pageEnd,
        section.testStart,
        section.testEnd
      )
    : sectionScopeLabel(section)

  return (
    <>
      {startsNewPart && (
        <tr>
          <th
            scope="colgroup"
            colSpan={6}
            className="border-b bg-muted/60 px-4 py-1.5 text-left text-[11px] font-medium text-muted-foreground"
          >
            {section.partTitle}
          </th>
        </tr>
      )}
      {startsNewParent && (
        <tr>
          <th
            scope="colgroup"
            colSpan={6}
            className="border-b bg-muted/40 px-4 py-1.5 pl-6 text-left text-[11px] font-medium text-foreground"
          >
            {section.parentTitle}
          </th>
        </tr>
      )}
      <tr className="align-top">
        <td className="border-b px-4 py-2.5">
          {/* Menü sağ uçta; başlık ve altındaki meta satırları solda akar. */}
          {studentId && (
            <SectionRowMenu
              studentId={studentId}
              bookTitle={book.title}
              sectionTitle={section.title}
              topicId={section.topicId}
              keepActive={!!section.topicId && !!keepActiveTopicIds?.has(section.topicId)}
              className="float-right ml-2 rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted"
            />
          )}
          {/* R5.3: müfredat sinyali YALNIZ konu başlığında; sayfa
              hücrelerinin R4 renklerine dokunulmaz (§5.2). */}
          {signalActive && (
            <span className="mr-1.5 inline-flex items-center" title={signalText ?? undefined}>
              <Circle aria-hidden className="size-2 fill-primary text-primary" />
              <span className="sr-only">{signalText}</span>
            </span>
          )}
          {readOnly ? (
            <span className={cn('text-sm', signalActive && 'font-semibold')}>
              {section.title}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onOpenChange(!open)}
              aria-expanded={open}
              className="flex items-center gap-1.5 text-left text-sm hover:underline"
            >
              <ChevronDown className={cn('size-3.5 shrink-0 transition-transform', open && 'rotate-180')} />
              <span className={cn(signalActive && 'font-semibold')}>{section.title}</span>
            </button>
          )}
          {/* R7-02 §6.4: Parça adı; R6-17'den kalan fasikül/tema etiketleri
              eski kayıtlarda hâlâ görünür. Hiçbiri yoksa satır bugünkü gibi
              sade kalır. */}
          {(section.partTitle ||
            section.groupLabel ||
            section.themeLabel ||
            metaTestRange ||
            outOfScope) && (
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {[
                section.partTitle,
                metaTestRange,
                section.groupLabel,
                section.themeLabel,
                outOfScope ? 'Plan dışı' : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
          {section.note && (
            <p className="mt-0.5 text-xs text-muted-foreground">{section.note}</p>
          )}
          {basketCount > 0 && (
            <p className="mt-0.5 text-xs text-primary">{basketCount} sayfa planda</p>
          )}
          {selectedCount > 0 && (
            <p className="mt-0.5 text-xs text-primary">
              {selectedCount} sayfa {mode === 'manage' ? 'seçili' : 'planda'}
            </p>
          )}
        </td>
        <td className="border-b px-3 py-2.5 text-muted-foreground tabular-nums">{scope || '–'}</td>
        <td className="border-b px-3 py-2.5 tabular-nums">
          {formatRanges(progress.completedRanges) || '–'}
        </td>
        <td className="border-b px-3 py-2.5 tabular-nums text-muted-foreground">
          {formatRanges(progress.inProgressRanges) || '–'}
        </td>
        <td className="border-b px-3 py-2.5 tabular-nums text-muted-foreground">
          {formatRanges(progress.remainingRanges) || '–'}
        </td>
        <td className="border-b px-3 py-2.5 text-right">
          <div className="flex flex-col items-end gap-1">
            <span className="text-sm font-medium tabular-nums">{formatPercent(progress.percentage)}</span>
            <ProgressBar
              value={progress.percentage}
              label={`${section.title} ilerlemesi`}
              className="w-20"
            />
            <span className="text-[11px] tabular-nums text-muted-foreground">
              {progress.completedPages}/{progress.totalPages} sayfa
            </span>
          </div>
        </td>
      </tr>

      {section.videoUrl && (
        <tr>
          <td colSpan={6} className="border-b px-4 pb-2 pt-0">
            <a
              href={section.videoUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:underline"
            >
              <Video className="size-3.5" />
              Bölüm videoları
            </a>
          </td>
        </tr>
      )}

      {open && !readOnly && (
        <tr>
          <td colSpan={6} className="border-b bg-muted/30 px-4 py-3">
            <div className="space-y-3">
              {mode === 'manage' && (
                <SectionStateSelect
                  book={book}
                  section={section}
                  onToggleSection={onToggleSection}
                />
              )}
              <RangePicker
                book={book}
                section={section}
                selectedTestIds={selectedTestIds}
                onToggleSection={onToggleSection}
                onAddToHomework={onAddToHomework}
                mode={mode}
              />
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

/**
 * Bölüm bazlı durum seçimi (R6-03 §7).
 *
 * KRİTİK: Seçim yalnız BU bölümün sayfalarına uygulanır. Kitap genelinde
 * bağlamsız bir "6-45" aralığı YOKTUR; farklı fasiküllerde aynı sayfa
 * numaraları tekrar edebilir ve bunlar ayrı fiziksel sayfalardır.
 */
function SectionStateSelect({
  book,
  section,
  onToggleSection,
}: {
  book: BookMapBook
  section: BookMapSection
  onToggleSection?: (bookId: string, testIds: string[]) => void
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium">{section.title} içinden seç</p>
      <div className="flex flex-wrap gap-1.5">
        {SECTION_SELECT_OPTIONS.map((option) => {
          const ids = selectByState(option.kind, section.tests)
          return (
            <button
              key={option.kind}
              type="button"
              disabled={ids.length === 0}
              onClick={() => onToggleSection?.(book.bookId, ids)}
              className="rounded-md border px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-muted disabled:cursor-default disabled:opacity-40"
            >
              {option.label}
              <span className="ml-1 tabular-nums">({ids.length})</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function RangePicker({
  book,
  section,
  selectedTestIds,
  onToggleSection,
  onAddToHomework,
  mode,
}: {
  book: BookMapBook
  section: BookMapSection
  selectedTestIds: Set<string>
  onToggleSection?: (bookId: string, testIds: string[]) => void
  onAddToHomework?: (bookId: string, testIds: string[]) => void
  mode: BookMapMode
}) {
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  /** Aralıktaki birimler; aralık okunamazsa null (hata yazılmıştır). */
  const unitsInRange = () => {
    setNotice(null)
    const { ranges, invalid } = parseRanges(value)
    if (invalid.length > 0) {
      setError(`Anlaşılamayan aralık: ${invalid.join(', ')}`)
      return null
    }
    if (ranges.length === 0) {
      setError('Örnek: 1-36, 42-48')
      return null
    }
    const wanted = new Set(pagesFromRanges(ranges))
    return section.tests.filter((t) => t.pageStart != null && wanted.has(t.pageStart))
  }

  // "Seç": aralığı seçime alır; seçim çubuğundaki işlemler (tamamlandı,
  // geri al, aktar, devret) bu seçim üzerinden çalışır.
  const select = () => {
    const units = unitsInRange()
    if (!units) return
    // Yalnız henüz verilmemiş sayfalar plana eklenir; tamamlanmış veya
    // hâlihazırda ödevde olan sayfayı create_homework_batch zaten reddeder.
    const ids = units.filter((t) => isSelectableState(t.state, mode)).map((t) => t.id)
    if (ids.length === 0) {
      setError(
        mode === 'manage'
          ? 'Bu aralıkta seçilebilecek sayfa yok.'
          : 'Bu aralıkta planlanabilecek sayfa yok.'
      )
      return
    }
    setError(null)
    setValue('')
    onToggleSection?.(book.bookId, ids)
  }

  // "Ödeve ekle" (26.11.2026 §3): en sık iş tek tık — aralık doğrudan
  // ödev sepetine. Uygunluk seçim çubuğundaki "Ödeve Ekle" ile AYNI kural
  // (lib/bulk-actions.ts); uygun olmayanların sebebi gizlenmez.
  const sectionSelected = selectedInSection(section, selectedTestIds)

  const addToHomework = () => {
    // Revize 2.0.1 §1: kutu BOŞKEN bölümdeki seçim eklenir. "Tümünü seç"
    // ya da "Henüz verilmeyenleri seç" sonrası bu düğme kırmızı örnek
    // uyarısı veriyordu; seçim yalnız ekranın tepesindeki çubuktan
    // ekleniyordu.
    const fromSelection = value.trim() === '' && sectionSelected.length > 0
    if (fromSelection) setNotice(null)
    const units = fromSelection
      ? section.tests.filter((t) => selectedTestIds.has(t.id))
      : unitsInRange()
    if (!units) return
    const ids = filterApplicable('assign', units)
    if (ids.length === 0) {
      setError(
        describeAssignEligibility(units.map((t) => t.state), 'sayfa') ??
          'Bu aralıkta ödeve eklenebilecek sayfa yok.'
      )
      return
    }
    setError(null)
    setValue('')
    // Aralıkla eklerken bölümdeki AYRI seçim korunur; görünür kılınır.
    const keptSelection = fromSelection ? 0 : sectionSelected.filter((id) => !ids.includes(id)).length
    setNotice(
      [
        describeAssignEligibility(units.map((t) => t.state), 'sayfa'),
        keptSelection > 0 ? `Bu bölümde ${keptSelection} seçili sayfa duruyor.` : null,
      ]
        .filter(Boolean)
        .join(' ') || null
    )
    onAddToHomework?.(book.bookId, ids)
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`range-${section.id}`} className="text-xs text-muted-foreground">
          Sayfalar
        </label>
        <Input
          id={`range-${section.id}`}
          className="h-8 w-56"
          placeholder="1-36, 42-48"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              if (onAddToHomework) addToHomework()
              else select()
            }
          }}
        />
        {onAddToHomework && (
          <Button type="button" size="sm" onClick={addToHomework}>
            <Plus className="size-3.5" />
            {value.trim() === '' && sectionSelected.length > 0
              ? `Ödeve ekle (${sectionSelected.length})`
              : 'Ödeve ekle'}
          </Button>
        )}
        <Button type="button" size="sm" variant="outline" onClick={select}>
          Seç
        </Button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
      {notice && <p className="text-xs text-muted-foreground">{notice}</p>}
    </div>
  )
}
