'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  Loader2,
  Copy,
  Check,
  Trash2,
  Send,
  CalendarDays,
  BookOpen,
  CircleCheck,
  UserRound,
  Hourglass,
  CircleAlert,
  CircleDashed,
  ChevronDown,
  ChevronUp,
  Info,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { flowMembership } from '@/lib/weekly-flow'
import { formatSessionLong } from '@/lib/service-structure'
import {
  dueAtFromLocal,
  formatDaysLeft,
  formatDueDateTime,
  formatBreakdown,
  localClock,
  summarizeLoad,
} from '@/lib/homework-load'
import { createHomeworkBatchAction, retryAttachBatchToFlowAction, startNewWeekAction } from './actions'
import { WeekTransitionDialog } from './week-transition-dialog'
import { BookPicker, type PendingBook, type PickerScope, type PoolBook } from './book-picker'
import { PlanCopyControl } from './plan-copy-control'
import { TemplateControl, type TemplateRef } from './template-control'
import { flowShortLabel, type FlowRef, type OpenWorkItem } from '@/lib/open-homework'
import { canCarry } from '@/lib/bulk-actions'
import { carryItemsAction } from '../../homework-actions'
import { saveWeeklyPlanDraftAction, clearWeeklyPlanDraftAction } from './draft-actions'
import {
  approveUnitsAction,
  completeUnitsManuallyAction,
  revertUnitsAction,
} from '../../books/[bookId]/map-actions'
import { BookMapGrid } from '@/components/shared/book-map-grid'
import { BulkActionPanel } from '@/components/shared/bulk-action-panel'
import type { BookMapBook } from '@/lib/book-map'
import { isSelectableState, formatSelectedUnits } from '@/lib/book-map'
import { buildShareText } from '@/lib/share-text'
import { resolveBasketItems, toHomeworkItems, type BasketUnit } from '@/lib/weekly-plan'
import { COUNTER_LABEL, localDateString, todayDateString } from '@/lib/homework-status'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { NativeSelect } from '@/components/ui/native-select'
import { bookLevelLabel } from '@/lib/book-taxonomy'
import { MetricTiles } from '@/components/shared/metric-tiles'
import { TempoStrip } from '@/components/shared/tempo-strip'
import { formatUnitCount, unitLabel } from '@/lib/unit-labels'
import { ProgressSummary } from '@/components/shared/progress-summary'
import { cn } from '@/lib/utils'
import { planSummary, type AcademicTask } from '@/lib/academic-tasks'
import { publishDraftTasksAction } from '../../dersler/actions'
import { TeacherTaskList } from '@/components/academic/teacher-task-list'
import { BulkPasteDialog } from '@/components/academic/bulk-paste-dialog'
import {
  defaultTargetPlan,
  nextPlanNo,
  planDisplayTitle,
  planPrefix,
  type HomeworkPlanRef,
} from '@/lib/homework-plan'

// Tek Kitap Haritası — öğretmenin kaynak üzerindeki ana çalışma yüzeyi
// (R7 / R6-03 güncellemesi).
//
// ÖNCESİ: aynı kitap verisi üzerinde İKİ ayrı çalışma bağlamı vardı — burada
// ödev sepeti (mode='plan'), kitap detayında Yönetim modu (mode='manage').
// Fonksiyonlar doğru çalışıyordu ama öğretmenin doğal akışını parçalıyordu:
// "ödev veriyorum" ile "yönetim yapıyorum" ayrı ekran mantıklarıydı.
//
// ŞİMDİ: tek harita, altı durum da seçilebilir; seçime göre uygun işlemler
// aktif olur. Kitap detayındaki harita salt görünüme indi ve buraya yönlendirir.
//
// İKİ AYRI KÜME (§1.2 güvenlik kuralı):
//   mapSelection — haritada seçili birimler. Bir kutuyu seçmek veri
//                  durumunu TEK BAŞINA değiştirmez; seçim yalnız yapılacak
//                  işlemin hedefidir.
//   basketIds    — "Ödeve Ekle" ile haftalık plan sepetine alınanlar. Durum
//                  ancak "Planı Yayınla" ile değişir. Taslak (019) bu kümeyi
//                  saklar.

/**
 * Sepet kaleminin harita bağlamı.
 *
 * Alanların tanımı lib/weekly-plan.ts'te (BasketUnit): sepetten yayına giden
 * dönüşüm orada, saf ve test edilebilir biçimde duruyor. Burada yalnız
 * arayüzün ihtiyaç duyduğu tek alan ekleniyor.
 */
interface SelectedTest extends BasketUnit {
  testTitle: string
}

interface Props {
  studentId: string
  termId: string
  workspaceId: string
  studentName: string
  books: BookMapBook[]
  /** R7: kitap detayından gelindiğinde harita bu kaynakta açılır. */
  initialBookId?: string
  /** 019 taslağından hidrate edilen seçimler (sayfa yenilemede korunur). */
  initialSelectedTestIds: string[]
  initialDueDate: string
  /** Son teslim saati "HH:MM" (İstanbul) — M1.0-01: teslim gün + saat. */
  initialDueTime: string
  /**
   * Akış yoksa ana temasın sıradaki oturumu (Koçluk > Birebir > Grup).
   * Yalnız bilgi etiketi için; değer zaten initialDueDate/Time'a işlenmiş.
   */
  fallbackDue: { dueAt: string; source: string; anchorServiceId: string } | null
  /**
   * Ödev akışı (26.11.2026) §5: açık hafta var ama son teslimi geçmiş
   * (kapatılmamış). activeFlow bu durumda null gelir; yayında "Geçen hafta
   * kapanmamış, kapatıp yeni haftaya yayımlayayım mı?" sorulur.
   */
  staleFlow?: { id: string; dueAt: string } | null
  /** Faz 2d: ödev şablonları; null = tablo yok (bölüm çizilmez). */
  templates?: TemplateRef[] | null
  /** 26.11.2026 §2: Ödev Ver içinden aktif etme ve havuzdan atama. */
  pendingBooks?: PendingBook[]
  poolBooks?: PoolBook[]
  scopes?: PickerScope[]
  initialTitle: string
  initialNote: string
  /**
   * Öğrencinin açık haftalık akışı (R7/05 §5). Yoksa null: ödev yine
   * verilir, yalnız bir haftaya bağlanmaz.
   */
  activeFlow: {
    id: string
    /** Kesinleşmiş kapanış — saatiyle, ekranda gösterilir. */
    dueAt: string
    /** Kapanışın YEREL günü — teslim tarihi alanının varsayılanı. */
    dueDate: string
    dueSource: 'anchor' | 'custom'
  } | null
  /** Bölüm satırı menüsündeki "Aktif Tut" toggle'ının yönü için (041). */
  keepActiveTopicIds: string[]
  /**
   * M1.0-03 ORTAK SEPET: öğretmenin bu öğrenci için taslak akademik
   * görevleri. Kitap seçimleri istemcide, görevler sunucuda (148) durur;
   * Planı Yayınla ikisini birlikte yayınlar.
   */
  draftTasks: AcademicTask[]
  /** Toplu Yapıştır için öğrencinin aktif dersleri. */
  courses: { id: string; name: string }[]
  /** İz V2 R04: hafta geçişinde yeni haftaya aktarılabilecek açık işler. */
  openWorkItems: OpenWorkItem[]
  openWorkFlows: FlowRef[]
  /** Aktif hafta dışındaki açık öğretmen görevleri (153, seçimli devir). */
  openTasks: AcademicTask[]
  /** Mini 05/06: öğrencinin ödev planları (156) — sepetin hedefi ve numara. */
  plans: HomeworkPlanRef[]
}

export function HomeworkBuilder({
  studentId,
  termId,
  workspaceId,
  studentName,
  books,
  initialBookId,
  initialSelectedTestIds,
  initialDueDate,
  initialDueTime,
  fallbackDue,
  staleFlow = null,
  templates = null,
  pendingBooks = [],
  poolBooks = [],
  scopes = [],
  initialTitle,
  initialNote,
  activeFlow,
  keepActiveTopicIds,
  draftTasks,
  courses,
  openWorkItems,
  openWorkFlows,
  openTasks,
  plans,
}: Props) {
  // Sunucudan dizi olarak gelir (Set serileştirilemez), burada kümeye çevrilir.
  const keepActiveTopicSet = useMemo(() => new Set(keepActiveTopicIds), [keepActiveTopicIds])
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [activeBookId, setActiveBookId] = useState(
    // R7: kitap detayından "Bu kitapta çalış" ile gelindiyse o kaynakta aç.
    () =>
      (initialBookId && books.some(b => b.bookId === initialBookId)
        ? initialBookId
        : books[0]?.bookId) ?? ''
  )
  const [dueDate, setDueDate] = useState(initialDueDate)
  const [dueTime, setDueTime] = useState(initialDueTime)
  // Son teslim akıştan MİRAS alınır; tarih alanı yalnız istisnada açılır
  // (§5: "Öğretmen isterse Farklı son teslim seçebilir"). Taslakta akışın
  // gününden farklı bir tarih kaydedilmişse istisna zaten seçilmiş
  // demektir ve alan açık gelir.
  const [customDue, setCustomDue] = useState(
    () => !activeFlow || (initialDueDate !== '' && initialDueDate !== activeFlow.dueDate)
  )
  // MİNİ 05/06 — SEPETİN HEDEFİ. Hangi Ödev Planı hazırlanıyor her zaman
  // yazılı: mevcut açık plana ekleme ("Planı güncelle") ya da yeni plan
  // ("Planı yayımla"). Varsayılan: teslimi geçmemiş son açık plan, yoksa
  // yeni. Yayından hemen sonra yeni plan, sayfa tazelenene dek yerelde
  // tutulur — ikinci aktarım aynı plana gitsin, yeni numara açılmasın.
  const [justPublished, setJustPublished] = useState<HomeworkPlanRef | null>(null)
  const allPlans = useMemo(
    () => (justPublished && !plans.some(p => p.id === justPublished.id) ? [justPublished, ...plans] : plans),
    [plans, justPublished]
  )
  const openPlans = allPlans.filter(p => p.status === 'open')
  const [targetPlanId, setTargetPlanId] = useState<string>(() => defaultTargetPlan(plans)?.id ?? 'new')
  const targetPlan = openPlans.find(p => p.id === targetPlanId) ?? null
  const newPlanNo = nextPlanNo(allPlans)
  // `title` yalnız öğretmenin AÇIKLAMASIDIR; numaralı ön ek plandan gelir
  // (Mini 06). Taslakta açıklama varsa o; yoksa hedef planın açıklaması.
  const [title, setTitle] = useState(
    () => initialTitle || (defaultTargetPlan(plans)?.titleSuffix ?? '')
  )

  function changeTarget(id: string) {
    setTargetPlanId(id)
    setTitle(openPlans.find(p => p.id === id)?.titleSuffix ?? '')
  }
  // Ödev notu (R6-05): ödev başına TEK isteğe bağlı alan.
  const [note, setNote] = useState(initialNote)
  const [serverError, setServerError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [panelOpen, setPanelOpen] = useState(true)
  const dueDateRef = useRef<HTMLInputElement>(null)

  // Sepet kitap bileşeninin İÇİNDE değil, bu üst katmanda tutulur — eğitmen
  // kitaplar arasında dolaşırken plan kaybolmaz (R3 v2 §B) ve taslak (019)
  // sayfa yenilemesinde geri gelir.
  const [basketIds, setBasketIds] = useState<Set<string>>(
    () => new Set(initialSelectedTestIds)
  )

  // Harita seçimi sepetten AYRIDIR (R7 §1.2): seçim yapılacak işlemin
  // hedefini belirler, veriyi değiştirmez ve plana kendiliğinden girmez.
  const [mapSelection, setMapSelection] = useState<Set<string>>(new Set())

  // Test id → kitap/bölüm bağlamı. Sepet ve "metni kopyala" bunu kullanır.
  const testIndex = useMemo(() => {
    const index = new Map<string, SelectedTest>()
    for (const book of books) {
      for (const section of book.sections) {
        section.tests.forEach((test, position) => {
          index.set(test.id, {
            student_book_assignment_id: book.assignmentId,
            book_test_id: test.id,
            bookId: book.bookId,
            bookTitle: book.title,
            sectionId: section.id,
            // R7 §1.4: sayfa bazlı kaynakta bölüm adı TEK BAŞINA yetmez —
            // "5-25" hangi fasikülün sayfaları? Parça adı sepette ve
            // WhatsApp metninde bölüm başlığının önüne yazılır.
            sectionTitle: section.partTitle
              ? `${section.partTitle} | ${section.title}`
              : section.title,
            testTitle: test.title,
            // Test kitabında matristeki sütun numarası (1 tabanlı); sayfa
            // takipli kitapta birim tek bir fiziksel sayfadır (022), o zaman
            // gösterilen numara gerçek sayfa numarasıdır.
            orderIndex:
              book.trackingMode === 'page' && test.pageStart != null
                ? test.pageStart
                : position + 1,
            trackingMode: book.trackingMode,
            // Revize Mini 02: açık kalemi olan birim sepete yalnız "Bu
            // haftaya aktar" ile girebilir (Ödeve Ekle not_assigned ister);
            // yayında devredilir. Taslağa yazılmaz, durumdan türer.
            carry: canCarry(test.state),
            homeworkItemId: test.homeworkItemId,
          })
        })
      }
    }
    return index
  }, [books])

  // Sepetin içeriği: yayınlanacak ve WhatsApp metnine girecek olan küme.
  //
  // Taslak (019) yazıldıktan sonra bir kitap havuzdan kaldırılmış veya
  // ataması silinmiş olabilir; o id'lerin haritada karşılığı yoktur ve
  // elenir (lib/weekly-plan.ts, R6-18 kabul #95).
  const selectedTests = useMemo(
    () => resolveBasketItems(basketIds, testIndex).units as SelectedTest[],
    [basketIds, testIndex]
  )

  const activeBook = books.find(b => b.bookId === activeBookId) ?? books[0]

  // Aktif kitabın metrikleri — hepsi mevcut harita verisinden sayılır, ek istek yok.
  const activeMetrics = useMemo(() => {
    if (!activeBook) return null
    let completed = 0
    let assigned = 0
    let pendingApproval = 0
    let overdue = 0
    for (const section of activeBook.sections) {
      for (const test of section.tests) {
        if (test.state === 'completed') completed++
        else if (test.state === 'pending_approval') pendingApproval++
        else if (test.state === 'overdue') overdue++
        else if (test.state === 'assigned' || test.state === 'returned') assigned++
      }
    }
    return {
      total: activeBook.totalTests,
      completed,
      assigned,
      pendingApproval,
      overdue,
      remaining: Math.max(0, activeBook.totalTests - completed),
    }
  }, [activeBook])

  // Haftalık planda hatırlatılacak video görevleri. Kitap veya bölüm
  // seviyesindeki video kaynağı, öğrenci-kitap tercihine göre mesaja
  // eklenir; hesap birimi değildir (R4 §6).
  const videoTasksByBookId = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const book of books) {
      if (book.videoMode === 'none') continue
      // Tercih "kaynak olarak göster" ise mesajda hatırlatma yapılmaz.
      if (book.videoDisplay !== 'weekly_reminder') continue
      const tasks =
        book.videoMode === 'book'
          ? [`${book.title} konu anlatım videolarını izle`]
          : book.sections
              .filter(s => s.videoUrl)
              .map(s => `${s.title} konu anlatım videolarını izle`)
      if (tasks.length > 0) map.set(book.bookId, tasks)
    }
    return map
  }, [books])

  // Kitap başlığı altında gruplanmış sepet ("Yeni Ödev Planı").
  const groupedSelection = useMemo(() => {
    const byBook = new Map<
      string,
      {
        bookId: string
        bookTitle: string
        trackingMode: string
        count: number
        sections: Map<string, { title: string; units: number[] }>
        videoTasks: string[]
      }
    >()
    for (const t of selectedTests) {
      const group = byBook.get(t.bookId) ?? {
        bookId: t.bookId,
        bookTitle: t.bookTitle,
        trackingMode: t.trackingMode,
        count: 0,
        sections: new Map<string, { title: string; units: number[] }>(),
        // Video plan temposuna girmez (R4 §6); yalnız mesajda hatırlatılır.
        videoTasks: videoTasksByBookId.get(t.bookId) ?? [],
      }
      group.count++
      const section = group.sections.get(t.sectionId) ?? { title: t.sectionTitle, units: [] }
      section.units.push(t.orderIndex)
      group.sections.set(t.sectionId, section)
      byBook.set(t.bookId, group)
    }
    // BÖLÜM SIRASI DETERMİNİSTİK (R7-06.07). Map ekleme sırasını
    // koruyor ve o sıra SEÇİM sırasıydı — öğretmen testleri hangi sırada
    // tıkladıysa kopyalanan metin o sırayı taşıyordu. Belge aynı sıranın
    // dört yüzeyde birden korunmasını istiyor; bu, metin yüzeyi.
    //
    // Ölçüt bölümün EN KÜÇÜK birim numarası: bir kitapta bölümler ayrık
    // test/sayfa aralıkları taşır, bu yüzden en küçük numara bölümün
    // kitap içindeki yerini birebir sıralar — ve bunun için sepete
    // ayrıca bölüm sırası taşımak gerekmiyor.
    for (const group of byBook.values()) {
      const ordered = [...group.sections.entries()].sort(
        (a, b) => Math.min(...a[1].units) - Math.min(...b[1].units)
      )
      group.sections = new Map(ordered)
    }
    return [...byBook.values()]
    // videoTasksByBookId bağımlılığı eksikti: öğretmen bir kitabın video
    // tercihini değiştirdiğinde sepet, seçim değişene kadar eski
    // hatırlatmayı göstermeye devam ediyordu.
  }, [selectedTests, videoTasksByBookId])

  // SON TESLİM ANI (M1.0-01 §2): akıştan miras alınıyorsa akışın kesin
  // anı; aksi hâlde seçilen gün + saat (İstanbul).
  const effectiveDueAt = useMemo<Date | null>(() => {
    // Mevcut plana eklemede teslim PLANINDIR; değişikliği plan işlemlerinden.
    if (targetPlan?.dueAt) return new Date(targetPlan.dueAt)
    if (activeFlow && !customDue) return new Date(activeFlow.dueAt)
    return dueAtFromLocal(dueDate, dueTime)
  }, [targetPlan, activeFlow, customDue, dueDate, dueTime])

  // YÜK ÖZETİ — sepet kartı ve WhatsApp metni AYNI nesneyi kullanır.
  const loadSummary = useMemo(
    () => summarizeLoad(selectedTests, dueDate || null, new Date()),
    [selectedTests, dueDate]
  )

  // ============================================================
  // TASLAK KAYDI (B05)
  //
  // Debounce'lu kaydedilir. upsert_weekly_plan_draft idempotent olduğu
  // için aynı payload'ın iki kez gitmesi zararsızdır.
  //
  // İKİ KURAL:
  //   1. Kayıtlar SIRAYLA gider (tek zincir). Paralel gitselerdi geç dönen
  //      eski istek sunucuda yeni taslağın ÜZERİNE yazabilirdi. Yayından
  //      sonraki temizlik de aynı zincirden geçer.
  //   2. Sonuç görünür. Eskiden dönüş hiç okunmuyordu: kayıt düşse bile
  //      öğretmen taslağının saklandığını sanıyordu. Durumu yalnız EN SON
  //      istenen kayıt belirler; eski bir yanıt yeni durumu ezemez.
  // ============================================================
  const [draftStatus, setDraftStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const draftChainRef = useRef<Promise<unknown>>(Promise.resolve())
  const draftSeqRef = useRef(0)

  const enqueueDraft = useCallback((run: () => Promise<{ error?: string }>) => {
    const seq = ++draftSeqRef.current
    setDraftStatus('saving')
    const next = draftChainRef.current.then(async () => {
      let failed: boolean
      try {
        failed = Boolean((await run()).error)
      } catch {
        failed = true
      }
      if (seq === draftSeqRef.current) setDraftStatus(failed ? 'error' : 'saved')
    })
    draftChainRef.current = next
    return next
  }, [])

  const saveDraftNow = useCallback(
    () =>
      enqueueDraft(() =>
        saveWeeklyPlanDraftAction(
          workspaceId,
          studentId,
          dueDate || undefined,
          title || undefined,
          toHomeworkItems(selectedTests),
          note || undefined,
          effectiveDueAt?.toISOString()
        )
      ),
    [enqueueDraft, selectedTests, dueDate, title, note, workspaceId, studentId, effectiveDueAt]
  )

  const isFirstRender = useRef(true)
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    const handle = setTimeout(() => void saveDraftNow(), 500)
    return () => clearTimeout(handle)
  }, [saveDraftNow])

  // Shift+tık aralık seçiminin çıpası: en son tıklanan hücre.
  const lastClickedRef = useRef<string | null>(null)

  const toggleTest = useCallback((_bookId: string, testId: string) => {
    lastClickedRef.current = testId
    setMapSelection(prev => {
      const next = new Set(prev)
      if (next.has(testId)) next.delete(testId)
      else next.add(testId)
      return next
    })
  }, [])

  const toggleSection = useCallback((_bookId: string, testIds: string[]) => {
    if (testIds.length === 0) return
    setMapSelection(prev => {
      const next = new Set(prev)
      const allSelected = testIds.every(id => next.has(id))
      for (const id of testIds) {
        if (allSelected) next.delete(id)
        else next.add(id)
      }
      return next
    })
  }, [])

  // Shift+tık aralık seçimi: son tıklanan hücre ile hedef arasındaki
  // SEÇİLEBİLİR testler seçilir. Kitap sınırı aşılmaz.
  const selectRange = useCallback(
    (bookId: string, testId: string) => {
      const book = books.find(b => b.bookId === bookId)
      const anchor = lastClickedRef.current
      if (!book || !anchor) {
        toggleTest(bookId, testId)
        return
      }

      const flat = book.sections.flatMap(section => section.tests)
      const from = flat.findIndex(t => t.id === anchor)
      const to = flat.findIndex(t => t.id === testId)
      if (from === -1 || to === -1) {
        toggleTest(bookId, testId)
        return
      }

      const [start, end] = from <= to ? [from, to] : [to, from]
      // Birleşik yüzeyde altı durum da seçilebilir (R7): aralık seçimi de
      // yönetim modunun seçilebilirlik kuralını kullanır.
      const ids = flat
        .slice(start, end + 1)
        .filter(t => isSelectableState(t.state, 'manage'))
        .map(t => t.id)

      lastClickedRef.current = testId
      setMapSelection(prev => {
        const next = new Set(prev)
        for (const id of ids) next.add(id)
        return next
      })
    },
    [books, toggleTest]
  )

  const clearMapSelection = useCallback(() => setMapSelection(new Set()), [])

  /** Dar ekran listesi için: sepete ekle/çıkar. */
  function toggleBasket(testId: string) {
    setBasketIds(prev => {
      const next = new Set(prev)
      if (next.has(testId)) next.delete(testId)
      else next.add(testId)
      return next
    })
  }

  // Mini 06: "Gelecek haftaya devret" ile bekletilen, henüz sepette olmayan işler.
  const deferredItems = openWorkItems.filter(
    i => i.status === 'pending' && i.carryRequested && !basketIds.has(i.bookTestId) && testIndex.has(i.bookTestId)
  )

  // Mini 06: sepetten tek tek / bölüm bölüm çıkarma — veri değişmez.
  const [expandedSection, setExpandedSection] = useState<string | null>(null)
  function removeFromBasket(testIds: string[]) {
    setBasketIds(prev => {
      const next = new Set(prev)
      for (const id of testIds) next.delete(id)
      return next
    })
  }

  function clearBasket() {
    setBasketIds(new Set())
  }

  /**
   * "Ödeve Ekle" — seçimi haftalık plan sepetine taşır.
   *
   * VERİYE DOKUNMAZ: durum ancak "Planı Yayınla" ile değişir. Panel yalnız
   * uygun (henüz verilmemiş) birimleri gönderir; sayım lib/bulk-actions.ts'te.
   */
  function addToBasket(unitIds: string[]) {
    if (unitIds.length === 0) return
    setBasketIds(prev => {
      const next = new Set(prev)
      for (const id of unitIds) next.add(id)
      return next
    })
    // Revize 2.0.1 §1: yalnız EKLENEN birimler seçimden çıkar. Bütün
    // seçimi silmek, başka bölümde yapılmış seçimi uyarısız kaybettiriyordu.
    // Üst çubuktaki "Ödeve Ekle (N)" tüm seçimi eklediği için sonuç aynı.
    setMapSelection(prev => {
      const next = new Set(prev)
      for (const id of unitIds) next.delete(id)
      return next
    })
  }

  /**
   * Yönetim işlemleri (Onayla / Tamamlandı Olarak İşle / Geri Al).
   *
   * Aynı RPC'leri kitap detayındaki harita da kullanıyordu; işlem sonrası
   * router.refresh() ile harita durumları anında güncellenir (kabul R6-03.5).
   * Geri alma geçmişi fiziksel olarak silmez — kayıt 'reverted' işaretlenir.
   */
  function reportBulk(verb: string) {
    return (result: { error?: string; success?: boolean; result?: Record<string, number> }) => {
      if (result.error) toast.error(result.error)
      else {
        toast.success(`Seçili çalışmalar ${verb}.`)
        router.refresh()
      }
      return result
    }
  }

  // Sepet boş değilse yayınlanabilir: kitap çalışması, akademik görev ya
  // da ikisi birden (M1.0-03 §5 — tek haftalık plan).
  const hasWork = selectedTests.length > 0 || draftTasks.length > 0
  const plan = planSummary(selectedTests.length, draftTasks)

  // REVİZE MİNİ 02 — sepetteki devirler ve geldikleri hafta.
  const carriedInBasket = selectedTests.filter(t => t.carry)
  const carriedItemIds = new Set(
    carriedInBasket.map(t => t.homeworkItemId).filter((id): id is string => !!id)
  )
  const carriedSourceWeeks = (() => {
    const flowById = new Map(openWorkFlows.map(f => [f.id, f]))
    const labels = new Set<string>()
    for (const item of openWorkItems) {
      if (carriedItemIds.has(item.id)) {
        labels.add(flowShortLabel(item.flowId ? flowById.get(item.flowId) : null))
      }
    }
    return labels.size > 0 ? `${[...labels].join(', ')}'dan` : null
  })()

  // HAFTA GEÇİŞİ (İz V2 R04). Aynı haftaya ek çalışma yeni hafta AÇMAZ:
  // son teslim aktif haftanın kapanış günü içindeyse doğrudan yayınlanır.
  // Dışındaysa ya da açık hafta yoksa önce küçük bir onay istenir.
  const effectiveDueDay = effectiveDueAt ? localDateString(effectiveDueAt) : dueDate
  // Mini 06: mevcut plana ekleme hafta AÇMAZ; geçiş yalnız yeni planda.
  const needsTransition = !targetPlan && (!activeFlow || effectiveDueDay > activeFlow.dueDate)
  const [transitionOpen, setTransitionOpen] = useState(false)
  const canPublish = hasWork && (!!targetPlan || !!dueDate)
  const [carryIds, setCarryIds] = useState<Set<string>>(new Set())
  const [carryTaskIds, setCarryTaskIds] = useState<Set<string>>(new Set())

  function handleSubmit() {
    if (!canPublish) return
    setServerError(null)
    if (needsTransition) {
      // "Gelecek haftaya devret" ile işaretlenmiş işler önceden seçili.
      setCarryIds(
        new Set(
          openWorkItems
            .filter(i => i.status === 'pending' && i.carryRequested && !carriedItemIds.has(i.id))
            .map(i => i.id)
        )
      )
      // Tarihsiz açık görevler önceden seçili: eskiden ekran açılışında
      // kendiliğinden taşınan küme buydu (148); artık öğretmen görüp seçer.
      setCarryTaskIds(new Set(openTasks.filter(t => t.undated).map(t => t.id)))
      setTransitionOpen(true)
      return
    }
    startTransition(publishNow)
  }

  function confirmTransition() {
    if (!effectiveDueAt) return
    const anchorDefault =
      !activeFlow && fallbackDue && new Date(fallbackDue.dueAt).getTime() === effectiveDueAt.getTime()
    startTransition(async () => {
      const opened = await startNewWeekAction({
        studentId,
        dueAt: effectiveDueAt.toISOString(),
        dueSource: anchorDefault ? 'anchor' : 'custom',
        anchorServiceId: anchorDefault ? fallbackDue.anchorServiceId : null,
        carryItemIds: [...carryIds],
        carryTaskIds: [...carryTaskIds],
      })
      if (opened.error) {
        toast.error(opened.error)
        return
      }
      if (opened.carryError) toast.warning(`Hafta açıldı; açık işler aktarılamadı: ${opened.carryError}`)
      else if (opened.carried || opened.carriedTasks) {
        toast.success(
          [
            opened.carried ? `${opened.carried} açık çalışma` : null,
            opened.carriedTasks ? `${opened.carriedTasks} görev` : null,
          ]
            .filter(Boolean)
            .join(' ve ') + ' yeni haftaya aktarıldı.'
        )
      }
      setTransitionOpen(false)
      await publishNow()
    })
  }

  function publishWithoutWeek() {
    setTransitionOpen(false)
    startTransition(publishNow)
  }

  async function publishNow() {
    // Mini 05/06: hedef plan. Boşsa yeni plan yayımlanır (numara burada,
    // sunucuda alınır); doluysa kalemler o planın partisine eklenir.
    const target = targetPlan
    let planId: string | null = target?.id ?? null
    let planNo: number | null = target?.planNo ?? null
    const publishDay = dueDate || (effectiveDueAt ? localDateString(effectiveDueAt) : '')
    let result: Awaited<ReturnType<typeof createHomeworkBatchAction>> | null = null
    if (selectedTests.length > 0) {
      result = await createHomeworkBatchAction(
        workspaceId,
        termId,
        studentId,
        publishDay,
        title.trim() || undefined,
        toHomeworkItems(selectedTests),
        note || undefined,
        effectiveDueAt?.toISOString(),
        planId
      )
      if (result?.error) {
        setServerError(result.error)
        return
      }
      // Yayınlanan plan taslakta durmamalı.
      await enqueueDraft(() => clearWeeklyPlanDraftAction(workspaceId, studentId))
      // R6-03.5: öğretmen yayından sonra AYNI Kitap Haritasında kalır ve yeni
      // durumları yerinde görür. Öğrenci sayfasına dönmek artık bir seçim,
      // zorunluluk değil.
      setBasketIds(new Set())
      clearMapSelection()
      setNote('')
      if (!result.error) {
        planId = result.planId ?? planId
        planNo = result.planNo ?? planNo
      }
    }

    // Akademik görevler plan son teslimini varsayılan alır; satır
    // istisnası (farklı tarih, tarihsiz) korunur (148).
    if (draftTasks.length > 0) {
      const published = await publishDraftTasksAction(
        studentId,
        effectiveDueAt?.toISOString() ?? null,
        planId,
        title.trim() || null
      )
      if (!published.error) {
        planId = published.planId ?? planId
        planNo = published.planNo ?? planNo
      }
      if (published.error) {
        if (!result) {
          setServerError(published.error)
          return
        }
        toast.error(`Kitap çalışmaları yayınlandı; görevler yayınlanamadı: ${published.error}`)
      }
    }

    const planLabel = planNo ? planPrefix(planNo) : 'Ödev planı'
    toast.success(target ? `${planLabel} güncellendi.` : `${planLabel} yayımlandı.`)
    // Yeni plan: hedef ona geçer — sonraki aktarımlar aynı plana eklenir.
    if (!target && planId && planNo) {
      setJustPublished({
        id: planId,
        planNo,
        titleSuffix: title.trim() || null,
        legacyTitle: null,
        publishedAt: new Date().toISOString(),
        initialDueAt: effectiveDueAt?.toISOString() ?? null,
        dueAt: effectiveDueAt?.toISOString() ?? null,
        status: 'open',
        closedAt: null,
        closingResult: null,
        batchId: result?.batchId ?? null,
      })
      setTargetPlanId(planId)
    }
    // Ödev bir haftaya bağlanamadıysa bu SÖYLENİR. Yayın başarılı
    // olduğu için hata değil uyarı; ama öğretmen haftanın toplamının
    // artmadığını bilmeden ekranda eksik sayı görürdü.
    //
    // Bağlama DÜŞTÜYSE (B06) toast kapanmaz ve tek aksiyonu yalnız
    // bağlamayı yeniden denemek: "Planı Yayınla"ya tekrar basmak ikinci
    // bir ödev oluştururdu.
    if (result?.attachFailed && result.batchId) {
      const batchId = result.batchId
      toast.warning(result.flowWarning, {
        duration: Infinity,
        action: {
          label: 'Bağlamayı tekrar dene',
          onClick: async () => {
            const retry = await retryAttachBatchToFlowAction(studentId, batchId)
            if (retry.error) toast.error(retry.error)
            else {
              if (retry.flowWarning) toast.warning(retry.flowWarning, { duration: 8000 })
              else toast.success('Ödev haftalık akışa bağlandı.')
              router.refresh()
            }
          },
        },
      })
    } else if (result?.flowWarning) {
      toast.warning(result.flowWarning, { duration: 8000 })
    }
    router.refresh()
  }

  function copyShareText() {
    // İz V2 H01: kitapsız plan (yalnız akademik görev) da kopyalanabilir.
    if (!hasWork) return
    // Metin üretimi lib/share-text.ts'te; sıkıştırma kuralları (R4 §7)
    // orada tek yerde duruyor ve testleniyor.
    navigator.clipboard.writeText(
      buildShareText({
        studentName,
        dueDate,
        dueAt: effectiveDueAt,
        load: loadSummary,
        books: groupedSelection.map(group => ({
          bookTitle: group.bookTitle,
          trackingMode: group.trackingMode,
          // R7-02: sepette zaten hesaplanan kitap bazlı adet metne taşınır.
          unitCount: group.count,
          sections: [...group.sections.values()].map(section => ({
            title: section.title,
            units: section.units,
          })),
          videoTasks: group.videoTasks,
        })),
        tasks: draftTasks.map(task => ({
          scopeName: task.scopeName,
          title: task.title,
          kind: task.kind,
          targetMinutes: task.targetMinutes,
          checklist: task.checklist.map(item => item.title),
        })),
        note: note || undefined,
      })
    )
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function focusDueDate() {
    dueDateRef.current?.focus()
    dueDateRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }

  return (
    <div className="space-y-5">
      {/* Başlık + aksiyonlar */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">{studentName}</span>
            <span className="text-muted-foreground/50">›</span>
            <h1 className="truncate text-xl font-semibold tracking-tight">
              {activeBook?.title ?? 'Ödev Planlama'}
            </h1>
            {activeBook && bookLevelLabel(activeBook.levelExam, activeBook.examType) && (
              <Badge variant="info">{bookLevelLabel(activeBook.levelExam, activeBook.examType)}</Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {[activeBook?.subject, activeBook?.publisher].filter(Boolean).join(' · ') ||
              'Haftalık plan hazırlanıyor'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={focusDueDate}>
            <CalendarDays />
            {dueDate ? formatDueDateTime(dueDate, effectiveDueAt) : 'Teslim tarihi'}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={copyShareText}
            disabled={!hasWork}
          >
            {copied ? <Check className="text-success" /> : <Copy />}
            {copied ? 'Kopyalandı!' : 'Ödev metnini kopyala'}
          </Button>
          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={isPending || !canPublish}
          >
            {isPending ? <Loader2 className="animate-spin" /> : <Send />}
            {targetPlan ? 'Planı güncelle' : 'Planı yayımla'}
          </Button>
        </div>
      </div>

      {/* R7-03: sepet artık 2xl'de değil lg'de sabitlenir. Amaç, öğretmenin
          Kitap Haritasından kopmadan çok kitaplı bir ödev sepeti
          hazırlayabilmesi. */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          {activeMetrics && (
            <MetricTiles
              metrics={[
                {
                  label: `Toplam ${unitLabel(activeBook?.trackingMode)}`,
                  value: activeMetrics.total,
                  icon: BookOpen,
                },
                {
                  label: COUNTER_LABEL.completed,
                  value: activeMetrics.completed,
                  tone: 'success',
                  icon: CircleCheck,
                },
                {
                  label: COUNTER_LABEL.pending,
                  value: activeMetrics.assigned,
                  tone: 'warning',
                  icon: UserRound,
                },
                {
                  label: COUNTER_LABEL.pendingApproval,
                  value: activeMetrics.pendingApproval,
                  tone: 'info',
                  icon: Hourglass,
                },
                {
                  label: COUNTER_LABEL.overdue,
                  value: activeMetrics.overdue,
                  tone: 'destructive',
                  icon: CircleAlert,
                },
                { label: 'Kalan', value: activeMetrics.remaining, icon: CircleDashed },
              ]}
            />
          )}

          {activeBook && (
            <>
              <TempoStrip
                startDate={activeBook.startDate}
                targetEndDate={activeBook.targetEndDate}
                totalUnits={activeBook.totalTests}
                completedUnits={activeBook.completedTests}
                trackingMode={activeBook.trackingMode}
              />
              <ProgressSummary
                trackingMode={activeBook.trackingMode}
                startDate={activeBook.startDate}
                targetEndDate={activeBook.targetEndDate}
                totalUnits={activeBook.totalTests}
                completedUnits={activeBook.completedTests}
                label={`${activeBook.title} ilerlemesi`}
              />
            </>
          )}

          <BookPicker
            studentId={studentId}
            activeBooks={books.map(b => ({ bookId: b.bookId, title: b.title }))}
            activeBookId={activeBook?.bookId ?? null}
            onSelectActive={setActiveBookId}
            pendingBooks={pendingBooks}
            poolBooks={poolBooks}
            scopes={scopes}
          />

          {/* Harita — masaüstü. Dar ekranda gizlenir (R3 v2 "Mobil karar"). */}
          <div className="hidden space-y-3 lg:block">
            {activeBook && (
              <>
                <BulkActionPanel
                  // M1.0-03 §6: bar haritanın HEMEN ÜSTÜNDE açılır, seçim
                  // yokken hiç görünmez; göz ve fare hareketi kısalır.
                  className="top-2 bottom-auto shadow-md"

                  book={activeBook}

                  selectedIds={mapSelection}

                  onClearSelection={clearMapSelection}

                  onAssign={addToBasket}

                  // Revize Mini 02: açık/süresi geçmiş iş sepete; yayında devir.
                  onCarry={addToBasket}

                  onCarryNext={async itemIds => {
                    const r = await carryItemsAction(studentId, itemIds, 'next')
                    if (r.error) return r
                    toast.success(
                      `${r.requested ?? itemIds.length} çalışma gelecek haftaya devredilecek; yeni hafta açılırken seçili gelir.`
                    )
                    router.refresh()
                    return r
                  }}

                  onComplete={(ids, studiedOn) =>

                    completeUnitsManuallyAction(studentId, activeBook.bookId, {

                      assignmentId: activeBook.assignmentId,

                      unitIds: ids,

                      studiedOn,

                    }).then(reportBulk('tamamlandı olarak işlendi'))

                  }

                  onApprove={ids =>

                    approveUnitsAction(studentId, activeBook.bookId, {

                      assignmentId: activeBook.assignmentId,

                      unitIds: ids,

                    }).then(reportBulk('onaylandı'))

                  }

                  onRevert={ids =>

                    revertUnitsAction(studentId, activeBook.bookId, {

                      assignmentId: activeBook.assignmentId,

                      unitIds: ids,

                    }).then(reportBulk('geri alındı'))

                  }

                />

                <p className="text-xs text-muted-foreground">
                  Çalışmaları seçmek durumlarını değiştirmez. Değişiklik yalnız
                  seçim barından bir işlem uyguladığınızda gerçekleşir.
                </p>
                <BookMapGrid
                  book={activeBook}
                  mode="manage"
                  selectedTestIds={mapSelection}
                  basketTestIds={basketIds}
                  onToggleTest={toggleTest}
                  onToggleSection={toggleSection}
                  onAddToHomework={(_bookId, ids) => {
                    addToBasket(ids)
                    toast.success(`${ids.length} sayfa ödeve eklendi.`)
                  }}
                  onSelectRange={selectRange}
                  studentId={studentId}
                  keepActiveTopicIds={keepActiveTopicSet}
                />
              </>
            )}
          </div>

          {/* Dar ekran: 18 sütunluk matris yerine sade liste. */}
          <div className="space-y-2 lg:hidden">
            <p className="text-xs text-muted-foreground">
              Kitap Haritası masaüstü içindir. Bu ekranda testler liste olarak seçilir.
            </p>
            {activeBook?.sections.map(section => (
              <div key={section.id} className="rounded-xl border bg-card p-3">
                <p className="mb-2 text-xs font-medium">{section.title}</p>
                <div className="flex flex-wrap gap-1.5">
                  {section.tests.map(test => {
                    // Dar ekranda yönetim işlemleri gösterilmez; liste
                    // doğrudan sepeti doldurur (R3 v2 "Mobil karar").
                    const selectable = isSelectableState(test.state)
                    const selected = basketIds.has(test.id)
                    return (
                      <button
                        key={test.id}
                        type="button"
                        disabled={!selectable}
                        onClick={() => toggleBasket(test.id)}
                        className={cn(
                          'rounded-md border px-2 py-1 text-xs',
                          selected
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'bg-card text-muted-foreground',
                          !selectable && 'cursor-not-allowed opacity-50'
                        )}
                      >
                        {test.title}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* YENİ ÖDEV PLANI — tüm kaynaklar tek sepette (R7-06.09).
            Panel MEVCUT HAFTAYI DEĞİL, henüz yayınlanmamış seçim
            sepetini temsil ediyor. "Bu Haftanın Planı" adı bu yüzden
            yanlış bir söz veriyordu: 6 test yayınlandıktan sonra panel
            0 kitap / 0 çalışma gösteriyor ve öğretmen haftanın
            boşaldığını sanıyordu. Yayınlanmış haftalık yük Haftalık
            Akış ekranında yaşıyor. */}
        <aside className="lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:self-start">
          {/* Panel bir dikey yığındır: başlık ve özet üstte sabit, seçim
              listesi TEK kaydırma alanı, yayınlama bloğu altta sabit. Böylece
              70 çalışmalık bir planda bile "Planı Yayınla" erişilebilir kalır
              ve sayfa aşırı uzamaz (R7-03). */}
          <div className="flex max-h-full flex-col overflow-hidden rounded-xl border bg-card">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3">
              <div className="flex min-w-0 items-center gap-1.5">
                <h2 className="truncate text-sm font-semibold">Haftalık Çalışma Planı</h2>
                <Info className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              </div>
              <button
                type="button"
                onClick={() => setPanelOpen(v => !v)}
                aria-expanded={panelOpen}
                aria-label={panelOpen ? 'Planı daralt' : 'Planı genişlet'}
                className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted"
              >
                {panelOpen ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
              </button>
            </div>

            {/* YÜK ÖZETİ (M1.0-01 §2) listeyle birlikte kaymaz: toplam,
                sayfa/test kırılımı, günlük ortalama ve son teslim her ekleme/
                çıkarmada yeniden hesaplanır. WhatsApp metni aynı özeti
                kullanır (lib/homework-load.ts). */}
            <div className="shrink-0 space-y-0.5 px-4 pt-3 text-xs" aria-live="polite">
              {/* Farklı birimler tek anlamsız toplamda birleşmez (M1.0-03 §5). */}
              <p>
                <span className="font-semibold tabular-nums">
                  Kitap çalışmaları: {loadSummary.total}
                </span>
                <span className="text-muted-foreground">
                  {' '}· {groupedSelection.length} kitap
                </span>
              </p>
              {/* Mini 02: sepetteki devirler ayrı söylenir — yayında kaynak
                  haftadaki kalem "Devredildi" olur, bu haftaya tek kez girer. */}
              {carriedInBasket.length > 0 && (
                <p className="text-muted-foreground">
                  <span className="font-medium text-foreground">Devir: {carriedInBasket.length} açık çalışma</span>
                  {carriedSourceWeeks && ` · ${carriedSourceWeeks}`}
                </p>
              )}
              {(plan.taskCount > 0 || plan.minutes > 0) && (
                <p className="tabular-nums">
                  <span className="font-semibold">Akademik görevler: {plan.taskCount}</span>
                  {plan.minutes > 0 && <span className="text-muted-foreground"> · Süre hedefi {plan.minutes} dk</span>}
                </p>
              )}
              {loadSummary.total > 0 && (
                <p className="tabular-nums text-muted-foreground">
                  {formatBreakdown(loadSummary)}
                </p>
              )}
              {loadSummary.total > 0 && loadSummary.dailyAverage !== null && (
                <p
                  className="tabular-nums text-muted-foreground"
                  title="Toplam çalışma / teslime kalan gün. Yaklaşık değerdir, günlük kota değildir."
                >
                  Günlük ort.: ~{loadSummary.dailyAverage} çalışma
                </p>
              )}
              <p className="text-muted-foreground">
                Son teslim:{' '}
                <span className="text-foreground">
                  {dueDate ? formatDueDateTime(dueDate, effectiveDueAt) : 'seçilmedi'}
                </span>
                {formatDaysLeft(loadSummary.daysLeft) && (
                  <span> · {formatDaysLeft(loadSummary.daysLeft)}</span>
                )}
              </p>
            </div>

            {panelOpen && (
              <>
                {/* MİNİ 06 — SONRAKİ PLANA BIRAKILANLAR. "Gelecek haftaya
                    devret" ile bekletilen işler yeni plan hazırlanırken burada
                    görünür. Sepete kendiliğinden girmez: taslağa gelmesi ve
                    yayın ayrı adımlardır. */}
                {!targetPlan && deferredItems.length > 0 && (
                  <div className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-info-border bg-info-subtle px-3 py-2 text-xs">
                    <span>Sonraki plana bırakılan {deferredItems.length} iş</span>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() =>
                        setBasketIds(prev => {
                          const next = new Set(prev)
                          for (const i of deferredItems) next.add(i.bookTestId)
                          return next
                        })
                      }
                    >
                      Sepete ekle
                    </Button>
                  </div>
                )}
                {selectedTests.length === 0 ? (
                  <p className={cn('px-4 py-4 text-xs text-muted-foreground', draftTasks.length > 0 && 'hidden')}>
                    Haritadan çalışma seçip &quot;Ödeve Ekle&quot; deyin. Kitap
                    değiştirdiğinizde ve sayfayı yenilediğinizde plan korunur.
                  </p>
                ) : (
                  <div className="min-h-0 flex-1 divide-y overflow-y-auto">
                    {groupedSelection.map(group => (
                      <div key={group.bookId} className="px-4 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveBookId(group.bookId)}
                            className="min-w-0 flex-1 text-left"
                            title="Bu kitabın haritasını göster"
                          >
                            <span
                              className={cn(
                                'truncate text-xs font-medium',
                                group.bookId === activeBook?.bookId && 'text-primary'
                              )}
                            >
                              {group.bookTitle}
                            </span>
                          </button>
                          <Badge variant="info" className="shrink-0 tabular-nums">
                            {formatUnitCount(group.count, group.trackingMode)}
                          </Badge>
                        </div>
                        {/* MİNİ 06 — TEKİL ÇIKARMA. Bölüm satırındaki × bölümün
                            seçimini, açılan listedeki × tek test/sayfayı sepetten
                            çıkarır. Veri değişmez: devredilen bir iş çıkarılırsa
                            yalnız devirden vazgeçilir, kaynak plandaki açık iş kalır. */}
                        <ul className="mt-2 space-y-1">
                          {[...group.sections.entries()].map(([sectionId, section]) => {
                            const key = `${group.bookId}:${sectionId}`
                            const sectionUnits = selectedTests.filter(
                              t => t.bookId === group.bookId && t.sectionId === sectionId
                            )
                            const expanded = expandedSection === key
                            return (
                              <li key={key} className="text-[11px]">
                                <div className="flex items-start justify-between gap-2">
                                  <button
                                    type="button"
                                    className="flex min-w-0 gap-1.5 text-left text-muted-foreground hover:text-foreground"
                                    onClick={() => setExpandedSection(expanded ? null : key)}
                                    aria-expanded={expanded}
                                    title="Tek tek çıkarmak için aç"
                                  >
                                    <span className="mt-1.5 size-1 shrink-0 rounded-full bg-primary/60" />
                                    <span className="truncate">{section.title}</span>
                                  </button>
                                  <span className="flex shrink-0 items-center gap-1 tabular-nums text-muted-foreground">
                                    {formatSelectedUnits(section.units, group.trackingMode)}
                                    <button
                                      type="button"
                                      className="rounded px-0.5 hover:text-destructive"
                                      aria-label={`${section.title} bölümünü sepetten çıkar`}
                                      onClick={() => removeFromBasket(sectionUnits.map(t => t.book_test_id))}
                                    >
                                      <X className="size-3" />
                                    </button>
                                  </span>
                                </div>
                                {expanded && (
                                  <ul className="mt-1 ml-3 flex flex-wrap gap-1">
                                    {[...sectionUnits]
                                      .sort((a, b) => a.orderIndex - b.orderIndex)
                                      .map(t => (
                                        <li
                                          key={t.book_test_id}
                                          className="inline-flex items-center gap-0.5 rounded border px-1 tabular-nums"
                                        >
                                          {formatSelectedUnits([t.orderIndex], t.trackingMode)}
                                          {t.carry && <span className="text-muted-foreground"> · devir</span>}
                                          <button
                                            type="button"
                                            className="hover:text-destructive"
                                            aria-label="Sepetten çıkar"
                                            onClick={() => removeFromBasket([t.book_test_id])}
                                          >
                                            <X className="size-3" />
                                          </button>
                                        </li>
                                      ))}
                                  </ul>
                                )}
                              </li>
                            )
                          })}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}

                <div className="max-h-64 shrink-0 overflow-y-auto border-t px-4 py-3">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium">Akademik görevler</span>
                    {courses.length > 0 && (
                      <BulkPasteDialog studentId={studentId} courses={courses} triggerLabel="Yapıştır" />
                    )}
                  </div>
                  <TeacherTaskList
                    studentId={studentId}
                    tasks={draftTasks}
                    showCourse
                    emptyText="Dersler ekranından Enter ile ya da Toplu Yapıştır ile eklenir."
                  />
                </div>

                <div className="shrink-0 space-y-3 overflow-y-auto border-t px-4 py-3">
                  {/* Faz 2a (PRD 10.4): önceki planı kopyala — görevler taslak,
                      kitaplarda aynı miktarın devamı sepete. */}
                  <PlanCopyControl studentId={studentId} plans={plans} books={books} onAddUnits={addToBasket} />
                  {/* Faz 2d (PRD 10.3): ödev şablonları — yalnız taslak görev üretir. */}
                  <TemplateControl studentId={studentId} templates={templates} draftTasks={draftTasks} />
                  {/* MİNİ 05/06 — HEDEF PLAN ve BAŞLIK. Numaralı ön ek sistemden
                      (yalnız yeni ve ayrı plan yayımlanınca artar), açıklama
                      öğretmenden. Sıra başlıktaki rakamdan hesaplanmaz. */}
                  <div className="space-y-1.5">
                    <Label htmlFor="targetPlan" className="text-xs">
                      Hedef plan
                    </Label>
                    <NativeSelect
                      id="targetPlan"
                      value={targetPlan ? targetPlan.id : 'new'}
                      onChange={e => changeTarget(e.target.value)}
                      disabled={isPending}
                    >
                      <option value="new">Yeni plan: {planPrefix(newPlanNo)}</option>
                      {openPlans.map(p => (
                        <option key={p.id} value={p.id}>
                          {planDisplayTitle(p)}
                          {p.dueAt ? ` · teslim ${formatSessionLong(p.dueAt)}` : ''}
                          {p.dueAt && new Date(p.dueAt) < new Date() ? ' (teslim geçti)' : ''}
                        </option>
                      ))}
                    </NativeSelect>
                    <p className="text-[11px] text-muted-foreground">
                      {targetPlan
                        ? 'Sepet bu plana eklenir; numara artmaz, yeni hafta açılmaz.'
                        : 'Yeni ve ayrı bir plan yayımlanır; numara yayında verilir.'}
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="title" className="text-xs">
                      Başlık
                    </Label>
                    <div className="flex items-center gap-1.5">
                      <span className="shrink-0 text-sm font-medium">
                        {targetPlan ? (targetPlan.legacyTitle ?? planPrefix(targetPlan.planNo)) : planPrefix(newPlanNo)}
                        {' ·'}
                      </span>
                      <Input
                        id="title"
                        placeholder="Açıklama (isteğe bağlı), örn: Yazılı Hazırlığı"
                        maxLength={160}
                        value={title}
                        onChange={e => setTitle(e.target.value)}
                      />
                    </div>
                  </div>
                  {/* SON TESLİM — varsayılan aktif Haftalık Akış'tan.
                      §1'in istediği satır: "Son teslim: 20 Eylül Pazar
                      10:00 — Aktif Haftalık Akış'tan otomatik. Yanında
                      yalnızca Değiştir işlemi bulunur." */}
                  <div className="space-y-1.5">
                    <Label htmlFor="dueDate" className="text-xs">
                      Son Teslim
                    </Label>

                    {targetPlan ? (
                      <div className="rounded-md border bg-muted/40 p-2.5">
                        <p className="text-sm font-medium">
                          {targetPlan.dueAt ? formatSessionLong(targetPlan.dueAt) : '—'}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Planın son teslimi. Değiştirmek için Genel Bakış &gt; Ödevler &gt; plan İşlemleri.
                        </p>
                      </div>
                    ) : activeFlow && !customDue ? (
                      <div className="rounded-md border bg-muted/40 p-2.5">
                        <p className="text-sm font-medium">
                          {formatSessionLong(activeFlow.dueAt)}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Aktif Haftalık Akış&apos;tan otomatik
                          {activeFlow.dueSource === 'custom'
                            ? ' (haftaya özel tarih seçilmiş)'
                            : ' (ana temastan)'}
                        </p>
                        <Button
                          size="xs"
                          variant="ghost"
                          className="mt-1.5 -ml-1"
                          onClick={() => setCustomDue(true)}
                        >
                          Değiştir
                        </Button>
                      </div>
                    ) : (
                      <>
                        <div className="flex gap-2">
                          <Input
                            id="dueDate"
                            ref={dueDateRef}
                            type="date"
                            value={dueDate}
                            onChange={e => setDueDate(e.target.value)}
                            min={todayDateString()}
                            className="min-w-0 flex-1"
                          />
                          <Input
                            id="dueTime"
                            type="time"
                            aria-label="Son teslim saati"
                            value={dueTime}
                            onChange={e => setDueTime(e.target.value)}
                            className="w-28"
                          />
                        </div>
                        {!activeFlow && fallbackDue && (
                          <p className="text-[11px] text-muted-foreground">
                            Varsayılan: sonraki {fallbackDue.source.toLocaleLowerCase('tr-TR')}{' '}
                            ({formatSessionLong(fallbackDue.dueAt)})
                          </p>
                        )}
                        {staleFlow && (
                          <p className="text-[11px] text-warning-foreground">
                            Geçen hafta ({formatSessionLong(staleFlow.dueAt)}) kapatılmamış. Yayımlarken kapatılıp
                            yeni hafta açılır.
                          </p>
                        )}
                        {activeFlow && (
                          <>
                            {/* Seçilen tarihin SONUCU anında yazılıyor.
                                Kural flowMembership'ten geliyor ve
                                sunucudaki attach_batch_to_flow ile aynı
                                gün karşılaştırmasını yapıyor — aksi hâlde
                                burada "bu haftaya eklenecek" yazan ödev
                                sunucuda bağlanmadan kalırdı. */}
                            {dueDate && (
                              <p
                                className={`text-[11px] ${
                                  flowMembership({
                                    batchDueAt: new Date(`${dueDate}T12:00:00`),
                                    flow: {
                                      dueAt: new Date(activeFlow.dueAt),
                                      status: 'active',
                                    },
                                  }) === 'active_flow'
                                    ? 'text-muted-foreground'
                                    : 'text-warning-foreground'
                                }`}
                              >
                                {flowMembership({
                                  batchDueAt: new Date(`${dueDate}T12:00:00`),
                                  flow: {
                                    dueAt: new Date(activeFlow.dueAt),
                                    status: 'active',
                                  },
                                }) === 'active_flow'
                                  ? 'Aktif haftanın içinde kalıyor; bu haftanın toplam yüküne eklenir.'
                                  : 'Aktif haftanın kapanışını aşıyor: bu haftanın toplamına karışmaz, gelecek akışa alınır.'}
                              </p>
                            )}
                            <Button
                              size="xs"
                              variant="ghost"
                              className="-ml-1"
                              onClick={() => {
                                setCustomDue(false)
                                setDueDate(activeFlow.dueDate)
                                setDueTime(localClock(new Date(activeFlow.dueAt)))
                              }}
                            >
                              Akışın son teslimine dön
                            </Button>
                          </>
                        )}
                        {/* Bayat hafta varken bu cümle uyarıyla çelişiyordu
                            (kabul testi 27.11.2026). */}
                        {!activeFlow && !staleFlow && (
                          <p className="text-[11px] text-muted-foreground">
                            Bu öğrencide açık haftalık akış yok; ödev bir
                            haftaya bağlanmaz.
                          </p>
                        )}
                      </>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="note" className="text-xs">
                      Ödev notu <span className="text-muted-foreground">(isteğe bağlı)</span>
                    </Label>
                    <Textarea
                      id="note"
                      rows={3}
                      maxLength={2000}
                      placeholder="Örn: Parçalı fonksiyona kadar çalış, yapamadığın soruları gruba at."
                      value={note}
                      onChange={e => setNote(e.target.value)}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Öğrencinin ödev detayında ve WhatsApp metninde görünür.
                    </p>
                  </div>

                  {serverError && <p className="text-sm text-destructive">{serverError}</p>}

                  <p className="text-[11px] text-muted-foreground" aria-live="polite">
                    {draftStatus === 'saving' && 'Taslak kaydediliyor…'}
                    {draftStatus === 'saved' && 'Taslak kaydedildi · yenileseniz de geri gelir'}
                    {draftStatus === 'error' && (
                      <span className="text-destructive">
                        Taslak kaydedilemedi — sayfayı yenilerseniz son değişiklikler kaybolur.{' '}
                        <button
                          type="button"
                          className="underline underline-offset-2"
                          onClick={() => void saveDraftNow()}
                        >
                          Tekrar dene
                        </button>
                      </span>
                    )}
                  </p>

                  <Button
                    className="w-full"
                    onClick={handleSubmit}
                    disabled={isPending || !canPublish}
                  >
                    {isPending ? <Loader2 className="animate-spin" /> : <Send />}
                    {targetPlan ? 'Planı güncelle' : 'Planı yayımla'}
                  </Button>
                  {!dueDate && selectedTests.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Yayınlamak için teslim tarihi girin.
                    </p>
                  )}
                  {selectedTests.length > 0 && (
                    <Button size="xs" variant="ghost" onClick={clearBasket} className="w-full">
                      <Trash2 />
                      Planı temizle
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        </aside>
      </div>

      <WeekTransitionDialog
        open={transitionOpen}
        onOpenChange={setTransitionOpen}
        activeFlowDueAt={activeFlow?.dueAt ?? null}
        staleFlowDueAt={staleFlow?.dueAt ?? null}
        newDueAt={effectiveDueAt}
        // Sepete zaten aktarılmış iş pencerede ikinci kez listelenmez (Mini 02).
        items={openWorkItems.filter(i => !carriedItemIds.has(i.id))}
        flows={openWorkFlows}
        selected={carryIds}
        onToggle={id =>
          setCarryIds(prev => {
            const next = new Set(prev)
            if (next.has(id)) next.delete(id)
            else next.add(id)
            return next
          })
        }
        onToggleAll={(ids, on) =>
          setCarryIds(prev => {
            const next = new Set(prev)
            for (const id of ids) {
              if (on) next.add(id)
              else next.delete(id)
            }
            return next
          })
        }
        tasks={openTasks}
        selectedTasks={carryTaskIds}
        onToggleTask={id =>
          setCarryTaskIds(prev => {
            const next = new Set(prev)
            if (next.has(id)) next.delete(id)
            else next.add(id)
            return next
          })
        }
        pending={isPending}
        onConfirm={confirmTransition}
        // Görev yayını açık hafta ister (148); yalnız kitap çalışması varken
        // eski yol (haftaya bağlamadan yayın) açık kalır.
        onPublishWithoutWeek={draftTasks.length === 0 ? publishWithoutWeek : null}
      />
    </div>
  )
}
