// Hedef kapsamı (R4 §5).
//
// Ana karar: mevcut plan matematiği doğru çalışıyor ve DEĞİŞTİRİLMEZ.
// Değişen tek şey "planın kapsamı"dır: hedef tüm kitap olabileceği gibi
// yalnızca seçili bölümler ya da seçili test/sayfa birimleri de olabilir.
//
// Bu modül, bir kitap haritası + aktif hedeften lib/plan-pace.ts'in
// beklediği T (toplam birim) ve C (onaylı tamamlanan birim) değerlerini
// üretir. plan-pace.ts'e tek bir satır bile eklemeye gerek yoktur.

import type { BookMapBook, BookMapSection, BookMapTarget } from './book-map'
import {
  countPages,
  formatPageRangeLabel,
  rangesFromPages,
  subtractRanges,
  type PageRange,
} from './page-ranges'

export interface PlanScope {
  /** Kapsamdaki birim id'leri (test veya sayfa). */
  unitIds: Set<string>
  totalUnits: number
  completedUnits: number
  /** Kitap atanmadan önce yapılmış olanlar (completedUnits'in içinde). */
  previousUnits: number
  /** Hedefin kendi tarihleri; yoksa atamanınkiler kullanılır. */
  startDate: string | null
  targetEndDate: string | null
  scopeType: BookMapTarget['scopeType']
  /** Kapsam tüm kitap değilse kullanıcıya gösterilecek kısa açıklama. */
  label: string
  /** Kapsam içi tamamlanma yüzdesi ("Plan tamamlandı %100"). */
  percentage: number
  /**
   * Kitabın GENEL tamamlanma yüzdesi — kapsamdan bağımsız (R6-04 kabul #34).
   *
   * Kapsam %66 seçiliyken seçili kapsamın tamamı bitirildiğinde plan %100
   * olur ama kitabın kendisi hâlâ %66'dır. İki sayı ayrı gösterilmeli,
   * yoksa "bitirdim" izlenimi yanlış olur.
   */
  bookPercentage: number
  /** Kitabın tamamındaki birim sayıları — bookPercentage'ın ham hâli. */
  bookTotalUnits: number
  bookCompletedUnits: number
}

export function isInScope(
  section: BookMapSection,
  testId: string,
  target: BookMapTarget | null
): boolean {
  if (!target || target.scopeType === 'whole_book') return true
  if (target.scopeType === 'sections') return target.sectionIds.includes(section.id)
  return target.unitIds.includes(testId)
}

/**
 * Bölüm, kitabın HEDEF KAPSAMINA dahil mi? (R5.3 §5.4)
 *
 * "Plan dışı" YALNIZ şu demektir: bu bölüm bu kitapta mevcut hedef
 * kapsama dahil değil. Kitabın Bekliyor olması, müfredat zamanının
 * gelmemesi veya başka bir kitabın bitmemesi anlamına GELMEZ.
 *
 * Dikkat: bu kontrol HEDEFE bakar, resolvePlanScope'un ürettiği kümeye
 * değil. Plan kümesi KP-03 gereği tamamlanmış birimleri her hâlükârda
 * içerir; onu ölçüt alsaydık, kapsamdan çıkarılmış ama içinde bitmiş iş
 * olan bir bölüm "plan dahil" görünürdü.
 */
export function isSectionInTarget(section: BookMapSection, target: BookMapTarget | null): boolean {
  if (!target || target.scopeType === 'whole_book') return true
  if (target.scopeType === 'sections') return target.sectionIds.includes(section.id)
  return section.tests.some((t) => target.unitIds.includes(t.id))
}

/**
 * Kitabın aktif hedefine göre plan kapsamını hesaplar.
 *
 * Hedef yoksa kapsam tüm kitaptır ve sonuç, bugünkü davranışla birebir
 * aynıdır (totalTests / completedTests).
 */
export function resolvePlanScope(book: BookMapBook): PlanScope {
  const target = book.target
  const unitIds = new Set<string>()
  let completedUnits = 0
  let previousUnits = 0

  for (const section of book.sections) {
    for (const test of section.tests) {
      const completed = test.state === 'completed'

      // R5.1 / KP-03: TAMAMLANMIŞ İŞ HER ZAMAN PLANA DAHİLDİR.
      //
      // "14 testlik bölümde 6 test tamamlanmışken bölüm Plan Dışı yapılırsa
      //  6 geçmişte kalır; kalan 8 hedef paydasından çıkar."
      //
      // Yani kapsam daraltmak yalnız YAPILMAMIŞ işi paydadan düşürür;
      // yapılmış iş hem payda hem payda-içi tamamlanan olarak kalır
      // (bölüm 6/6 olur). Aksi halde bir bölümü plan dışı bırakmak plan
      // yüzdesini geriye zıplatırdı — "plan değişebilir, geçmiş çalışma
      // değişmez" ilkesinin (§2.5) doğrudan ihlali.
      if (!completed && !isInScope(section, test.id, target)) continue

      unitIds.add(test.id)
      if (completed) completedUnits++
      if (completed && test.previouslyDone) previousUnits++
    }
  }

  // Kitap geneli, kapsamdan bağımsız olarak ayrıca sayılır.
  let bookTotalUnits = 0
  let bookCompletedUnits = 0
  for (const section of book.sections) {
    for (const test of section.tests) {
      bookTotalUnits++
      if (test.state === 'completed') bookCompletedUnits++
    }
  }

  const totalUnits = unitIds.size

  return {
    unitIds,
    totalUnits,
    completedUnits,
    previousUnits,
    startDate: target?.startDate ?? book.startDate,
    targetEndDate: target?.targetDate ?? book.targetEndDate,
    scopeType: target?.scopeType ?? 'whole_book',
    label: scopeLabel(book, target),
    percentage: totalUnits === 0 ? 0 : Math.round((completedUnits / totalUnits) * 100),
    bookPercentage:
      bookTotalUnits === 0 ? 0 : Math.round((bookCompletedUnits / bookTotalUnits) * 100),
    bookTotalUnits,
    bookCompletedUnits,
  }
}

/**
 * Ara Hedef kapsamı (R6-04).
 *
 * Kaynak Hedefi ile AYNI matematiği kullanır; tek fark hangi hedef satırından
 * beslendiğidir. Ara hedef yoksa null döner — çağıran taraf o zaman yalnız
 * Kaynak Hedefini gösterir.
 *
 * Ara hedefin tamamlanması ana hedefin kalanını zaten azaltır (ikisi de aynı
 * completion verisini okur), bu yüzden ana tempo kendiliğinden yeniden
 * hesaplanır; ayrıca bir bağ kurmaya gerek yoktur (kabul #32).
 */
export function resolveInterimScope(book: BookMapBook): PlanScope | null {
  if (!book.interimTarget) return null
  return resolvePlanScope({ ...book, target: book.interimTarget })
}

function scopeLabel(book: BookMapBook, target: BookMapTarget | null): string {
  if (!target || target.scopeType === 'whole_book') return 'Tüm kitap'

  if (target.scopeType === 'sections') {
    const names = book.sections
      .filter((s) => target.sectionIds.includes(s.id))
      .map((s) => (book.trackingMode === 'page' ? `${s.title} ${sectionScopeLabel(s)}` : s.title))
    if (names.length === 0) return 'Seçili bölüm yok'
    if (names.length <= 2) return names.join(', ')
    return `${names.slice(0, 2).join(', ')} +${names.length - 2} bölüm`
  }

  const count = target.unitIds.length
  return book.trackingMode === 'page' ? `${count} sayfa` : `${count} test`
}

/** "sf. 1-56" — bölümün fiziksel kapsamı. */
export function sectionScopeLabel(section: BookMapSection): string {
  if (section.pageStart == null || section.pageEnd == null) return ''
  return formatPageRangeLabel([{ start: section.pageStart, end: section.pageEnd }])
}

export interface SectionPageProgress {
  /** Bölümün kapsadığı benzersiz sayfa sayısı. */
  totalPages: number
  completedPages: number
  /** Öğretmen onayı bekleyen veya ödevde olan sayfalar. */
  inProgressPages: number
  completedRanges: PageRange[]
  inProgressRanges: PageRange[]
  /** Kapsamdan onaylıların çıkarılmasıyla türetilir (R4 §4). */
  remainingRanges: PageRange[]
  percentage: number
}

/**
 * Sayfa takipli bir bölümün ilerlemesi.
 *
 * Yüzde YALNIZCA öğretmen tarafından onaylanmış benzersiz sayfalar
 * üzerinden hesaplanır. Aynı sayfa farklı haftalarda tekrar atansa bile
 * ikinci kez sayılmaz: sayfa = tek birim satırı olduğu için bu veri
 * modelinin doğal sonucudur.
 */
export function sectionPageProgress(section: BookMapSection): SectionPageProgress {
  const scopePages = section.tests
    .map((t) => t.pageStart)
    .filter((n): n is number => n != null)

  const completed = section.tests
    .filter((t) => t.state === 'completed')
    .map((t) => t.pageStart)
    .filter((n): n is number => n != null)

  const inProgress = section.tests
    .filter((t) => t.state === 'assigned' || t.state === 'pending_approval' || t.state === 'overdue')
    .map((t) => t.pageStart)
    .filter((n): n is number => n != null)

  const scopeRanges = rangesFromPages(scopePages)
  const completedRanges = rangesFromPages(completed)
  const inProgressRanges = rangesFromPages(inProgress)

  const totalPages = countPages(scopeRanges)
  const completedPages = countPages(completedRanges)

  return {
    totalPages,
    completedPages,
    inProgressPages: countPages(inProgressRanges),
    completedRanges,
    inProgressRanges,
    remainingRanges: subtractRanges(scopeRanges, completedRanges),
    percentage: totalPages === 0 ? 0 : Math.round((completedPages / totalPages) * 100),
  }
}

/**
 * Bölümü plan dışı bırakır ya da plana alır: Kaynak Hedefi'nin YENİ hali.
 * Aynı hedef kaydı değişir, ayrı bir "plan dışı" bayrağı yoktur. Bütün bölümler
 * planda kalınca hedef yeniden "Tüm kitap" olur. Planda hiç bölüm kalmayacaksa
 * null döner; çağıran uyarır.
 */
export function targetWithSection(
  book: BookMapBook,
  sectionId: string,
  inPlan: boolean
): Pick<BookMapTarget, 'startDate' | 'targetDate' | 'scopeType' | 'sectionIds' | 'unitIds'> | null {
  const target = book.target
  const dates = {
    startDate: target?.startDate ?? book.startDate,
    targetDate: target?.targetDate ?? book.targetEndDate,
  }
  if (target?.scopeType === 'units') {
    const own = (book.sections.find((s) => s.id === sectionId)?.tests ?? []).map((t) => t.id)
    const rest = target.unitIds.filter((id) => !own.includes(id))
    const unitIds = inPlan ? [...rest, ...own] : rest
    return unitIds.length ? { ...dates, scopeType: 'units', sectionIds: [], unitIds } : null
  }
  const sectionIds = book.sections
    .filter((s) => (s.id === sectionId ? inPlan : isSectionInTarget(s, target)))
    .map((s) => s.id)
  if (sectionIds.length === 0) return null
  if (sectionIds.length === book.sections.length) return { ...dates, scopeType: 'whole_book', sectionIds: [], unitIds: [] }
  return { ...dates, scopeType: 'sections', sectionIds, unitIds: [] }
}
