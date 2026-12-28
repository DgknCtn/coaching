'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { actionToast } from '@/lib/undo-toast'
import {
  Archive,
  ArrowRightToLine,
  CalendarClock,
  CalendarCog,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  ListTodo,
  Loader2,
  RotateCcw,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { HomeworkBatchRow } from '@/components/shared/homework-batch-row'
import {
  BulkItemDrawer,
  type BulkDrawerAction,
  type BulkDrawerItem,
} from '@/components/shared/bulk-item-drawer'
import { studiedDay, studiedDayLabel } from '@/lib/studied-day'
import type { HomeworkDetailBook } from '@/lib/homework-detail'
import { formatDueDateTime } from '@/lib/homework-load'
import { formatSelectedUnits } from '@/lib/book-map'
import { formatRelativeTime } from '@/lib/student-attention'
import { formatSessionLong } from '@/lib/service-structure'
import { flowShortLabel, type FlowRef, type OpenWork } from '@/lib/open-homework'
import { summarizeWork, type WorkSummary } from '@iz/shared/work-summary'
import {
  planDisplayTitle,
  planResultLine,
  type HomeworkPlanRef,
  type PlanResult,
} from '@/lib/homework-plan'
import { PlanActionsDialog } from './plan-actions-dialog'
import {
  approveItemsAction,
  carryItemsAction,
  completeItemsManuallyAction,
  releaseFromActiveLoadAction,
  releaseItemsAction,
  restoreToActiveLoadAction,
} from './homework-actions'

// YAYINLANAN ÖDEVLER — R7-06.01.
//
// ============================================================
// NEDEN CLIENT BİLEŞENİ OLDU
//
// Liste page.tsx içinde satır içi ve tamamen sunucuda render ediliyordu;
// hiçbir işlemi yoktu. Belge iki yeni yetenek istiyor: *"Ödev kartında
// tekil işlem ve çoklu seçim/toplu işlem bulunmalı."* Seçim durumu
// istemcide yaşamak zorunda.
//
// SATIR GÖVDESİ ORTAK: `HomeworkBatchRow` ve `buildHomeworkDetail` veli
// ekranında da kullanılıyor. Burada eklenen yalnız seçim kutusu, işlem
// düğmesi, plan sonucu ve arşiv bloğu.
//
// ============================================================
// "SİL" DEĞİL "AKTİF YÜKTEN ÇIKAR"
//
// Ad bilinçli: işlem hiçbir şey silmiyor. Belge: *"Geçmiş kayıt
// silinmemeli; tarihçede 'Aktif yükten çıkarıldı' durumuyla kalmalı."*
// Bu yüzden ekranda da bir yıkım işlemi gibi görünmüyor — kırmızı
// değil, nötr.

/** Sağ işlem panelinin satırı (M1.0-01 §4). */
export interface PublishedItem {
  id: string
  /** pending | pending_approval | completed | cancelled */
  status: string
  bookId?: string | null
  bookTitle: string | null
  /** Kontrol panelinin ders başlığı; kalemler ders ve kitap sırasıyla gelir (D4). */
  course?: string
  trackingMode: string | null
  sectionTitle: string | null
  unitTitle: string | null
  unitNumber: number | null
  submittedAt: string | null
  /** Öğrencinin bildirdiği çalışma günü (Revize 2.0.1 §2). */
  studiedOn?: string | null
}

export interface PublishedBatch {
  id: string
  title: string | null
  dueDate: string
  /** Son teslim anı (132); eski kayıtlarda null olabilir. */
  dueAt: string | null
  description: string | null
  detail: HomeworkDetailBook[]
  /** 'archived' ise ödev aktif yükten çıkarılmış. */
  status: string
  /** Partinin bağlı olduğu hafta (077); akıştan önceki ödevlerde null. */
  weeklyFlowId: string | null
  items: PublishedItem[]
  /** Mini 05/06: bağlı Ödev Planı (156); geçiş öncesi kayıtta da var. */
  plan?: HomeworkPlanRef | null
  /** Verilen iptalleri DÜŞMEZ; kapalı planda kapanış sonucu. */
  result?: PlanResult | null
  /** Planın güncel mesajı (yalnız açık planlar). */
  message?: string | null
}

/** Kitap partisi olmayan (yalnız görevli) açık plan — kartı yok, satırı var. */
export type TaskOnlyPlan = HomeworkPlanRef & { message: string | null }

/** Eski kayıtta saat yok: o günün sonu. */
const dueOf = (b: PublishedBatch) => b.dueAt ?? `${b.dueDate}T23:59:59+03:00`

const OPEN_STATUSES = new Set(['pending', 'pending_approval'])

/**
 * DEVİR EYLEMLERİ — İz V2 R03. Tekil ödev paneli ve "Açık çalışmalar"
 * paneli AYNI iki eylemi kullanır. Yalnız teslim edilmemiş (pending)
 * kalem devredilebilir; onaya gönderilmiş iş öğrencinin yaptığı iştir.
 */
function carryActions({
  studentId,
  activeFlow,
  eligibleCurrent,
  eligibleNext,
}: {
  studentId: string
  activeFlow: FlowRef | null
  eligibleCurrent: (id: string) => boolean
  eligibleNext: (id: string) => boolean
}): BulkDrawerAction[] {
  const actions: BulkDrawerAction[] = []
  if (activeFlow) {
    actions.push({
      key: 'carry-current',
      label: n => `${n} çalışmayı bu haftaya devret`,
      icon: ArrowRightToLine,
      variant: 'outline',
      eligible: eligibleCurrent,
      run: async ids => {
        const res = await carryItemsAction(studentId, ids, 'current')
        if (res.error) return { error: res.error }
        return {
          undo: { studentId, undoId: res.undoId },
          message: `${res.carried ?? 0} çalışma ${flowShortLabel(activeFlow).toLocaleLowerCase('tr-TR')}ya devredildi; eski haftanın sonucu değişmedi.`,
        }
      },
    })
  }
  actions.push({
    key: 'carry-next',
    label: n => `${n} çalışmayı gelecek haftaya devret`,
    icon: CalendarClock,
    variant: 'outline',
    eligible: eligibleNext,
    run: async ids => {
      const res = await carryItemsAction(studentId, ids, 'next')
      if (res.error) return { error: res.error }
      return {
        undo: { studentId, undoId: res.undoId },
        message: `${res.requested ?? 0} çalışma gelecek haftaya devredilecek; yeni hafta açılırken seçili gelir.`,
      }
    },
  })
  return actions
}

/** Devrin hedefini İŞLEMDEN ÖNCE söyler (hedef hafta + yeni son teslim). */
function carryTargetNote(activeFlow: FlowRef | null): string {
  const next =
    'Gelecek haftaya devret: yeni hafta açılırken (Ödev Planlama) seçili gelir; son teslim o haftanınki olur.'
  if (!activeFlow) {
    return `Açık hafta yok; "Bu haftaya devret" için önce yeni haftayı açın. ${next}`
  }
  return `Bu haftaya devret: ${flowShortLabel(activeFlow)} · yeni son teslim ${formatSessionLong(activeFlow.dueAt)}. Yalnız kalan iş taşınır. ${next}`
}

function itemLabel(item: Pick<PublishedItem, 'unitNumber' | 'trackingMode' | 'unitTitle'>): string {
  if (item.unitNumber != null && item.trackingMode) {
    const label = formatSelectedUnits([item.unitNumber], item.trackingMode)
    if (label) return label
  }
  return item.unitTitle ?? 'Çalışma'
}

export function PublishedHomeworkList({
  studentId,
  batches,
  activeFlowId,
  openWork,
  standaloneTaskPlans = [],
  studentName,
}: {
  studentId: string
  /** Ödev yoklaması metni için (Calendar belgesi §4). */
  studentName?: string
  batches: PublishedBatch[]
  /** İz V2 R03: tüm açık çalışmalar + hafta etiketleri (20 parti sınırı yok). */
  openWork: OpenWork | null
  /** Mini 05/06: yalnız görev içeren açık planlar (kitap partisi yok). */
  standaloneTaskPlans?: TaskOnlyPlan[]
  /**
   * Aktif Haftalık Akış — "Yeniden Aktifleştir" için ZORUNLU hedef.
   *
   * Yoksa düğme hiç gösterilmez: belge eski teslim tarihinin
   * diriltilmemesini, ödevin *"aktif/gelecek Haftalık Akış seçilerek
   * yeni akışın son teslimini miras"* almasını şart koşuyor. Hedef akış
   * olmadan miras alınacak bir tarih yok.
   */
  activeFlowId: string | null
}) {
  const active = batches.filter(b => b.status !== 'archived')
  const released = batches.filter(b => b.status === 'archived')

  const router = useRouter()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [panelBatch, setPanelBatch] = useState<PublishedBatch | null>(null)
  const [openPanel, setOpenPanel] = useState(false)
  // Mini 05/06: plan işlemleri (teslim, açıklama, mesaj, kapat).
  const [planDialog, setPlanDialog] = useState<{
    plan: HomeworkPlanRef
    result: PlanResult | null
    message: string | null
  } | null>(null)
  const [isPending, startTransition] = useTransition()
  // KİTAP GİRİŞİ 4 · "tamamlandı işaretle" sonrası kart sayfa yenilenene
  // dek eski hâlinde kalıyordu. Yeni `batches` gelene kadar panelde
  // onaylanan ya da tamamlanan işler İYİMSER sayılır; gelince gerçek
  // durum geçerli olur.
  const [justDone, setJustDone] = useState<ReadonlySet<string>>(new Set())
  const [doneBase, setDoneBase] = useState(batches)
  if (doneBase !== batches) {
    setDoneBase(batches)
    setJustDone(new Set())
  }
  const summaryOf = (batch: PublishedBatch) =>
    summarizeWork(
      batch.items.map(i => ({
        status: justDone.has(i.id) ? 'completed' : i.status,
        dueDate: batch.dueDate,
        trackingMode: i.trackingMode,
      }))
    )
  const activeFlow = openWork?.activeFlow ?? null
  const openItems = openWork?.items ?? []
  const submittedCount = openItems.filter(i => i.status === 'pending_approval').length

  function toggle(id: string) {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function release(ids: string[]) {
    startTransition(async () => {
      const res = await releaseFromActiveLoadAction(studentId, ids)
      if (res?.error) {
        toast.error(res.error)
        return
      }
      setSelected(new Set())
      actionToast(
        ids.length === 1 ? 'Ödev aktif yükten çıkarıldı.' : `${ids.length} ödev aktif yükten çıkarıldı.`,
        studentId,
        res.undoId
      )
    })
  }

  return (
    <div className="space-y-4">
      {/* İz V2 R03: tüm açık çalışmalar tek yerden. Mesaj artık PLAN başına
          (Mini 05/06) — her kartın "Plan" işlemlerinde. */}
      {openItems.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            {openItems.length > 0
              ? `${openItems.length} açık çalışma${submittedCount > 0 ? ` · ${submittedCount} onaya gönderildi` : ''}`
              : 'Açık çalışma yok'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {openItems.length > 0 && (
              <Button size="sm" variant="outline" onClick={() => setOpenPanel(true)} aria-haspopup="dialog">
                <ListTodo />
                Açık çalışmalar ({openItems.length})
              </Button>
            )}
          </div>
        </div>
      )}

      {openPanel && openWork && (
        <OpenWorkPanel
          studentId={studentId}
          openWork={openWork}
          onClose={() => setOpenPanel(false)}
          onDone={() => {
            setOpenPanel(false)
            router.refresh()
          }}
        />
      )}

      {/* TOPLU İŞLEM ŞERİDİ — yalnız seçim varken görünür. Boşken de
          durması, hiçbir şey yapamayacak bir düğmeyi sürekli ekranda
          tutmak olurdu. */}
      {selected.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-info-border bg-info-subtle px-4 py-3">
          <p className="text-sm font-medium">{selected.size} ödev seçili</p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Seçimi temizle
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={isPending}
              onClick={() => release([...selected])}
            >
              {isPending ? <Loader2 className="animate-spin" /> : <Archive />}
              Aktif Yükten Çıkar ({selected.size})
            </Button>
          </div>
        </div>
      )}

      <ul className="divide-y overflow-hidden rounded-lg border bg-card">
        {active.map(batch => (
          <li key={batch.id} className="flex items-start pl-4 pr-3 py-1">
            <input
              type="checkbox"
              checked={selected.has(batch.id)}
              onChange={() => toggle(batch.id)}
              aria-label={`${batch.title ?? 'Ödev'} seç`}
              className="mt-5 size-4 shrink-0 accent-primary"
            />
            {/* Telefonda ad ilk satırda tek başına, düğmeler altta (G1). */}
            <div className="min-w-0 flex-1 sm:flex sm:items-start sm:gap-3">
              <div className="min-w-0 sm:flex-1">
                <PublishedRow batch={batch} summary={summaryOf(batch)} />
              </div>
              {/* TEKİL İŞLEM (M1.0-01 §4.1): "Aktif Yükten Çıkar" tek ana
                  aksiyon olmaktan çıktı; "İşlemler" sağ paneli açar ve
                  panelde onayla / tamamlandı işaretle / aktif yükten çıkar
                  bulunur. Satırın kendisi detay aç/kapa taşıdığı için panel
                  ayrı düğmeden açılır. */}
              <div className="flex flex-wrap items-center gap-2 pb-3 pl-10 sm:mt-3 sm:shrink-0 sm:flex-col sm:items-end sm:gap-1 sm:pb-0 sm:pl-0">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => setPanelBatch(batch)}
                  aria-haspopup="dialog"
                >
                  İşlemler
                  <ChevronDown />
                </Button>
                {batch.plan && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setPlanDialog({ plan: batch.plan!, result: batch.result ?? null, message: batch.message ?? null })
                    }
                    aria-haspopup="dialog"
                  >
                    <CalendarCog />
                    Plan
                  </Button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>

      {standaloneTaskPlans.length > 0 && (
        <ul className="divide-y rounded-lg border bg-card text-sm">
          {standaloneTaskPlans.map(p => (
            <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2">
              <span className="min-w-0">
                <span className="font-medium">{planDisplayTitle(p)}</span>
                <span className="text-xs text-muted-foreground">
                  {' '}· yalnız görev{p.dueAt ? ` · teslim ${formatDueDateTime(null, p.dueAt)}` : ''}
                </span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setPlanDialog({ plan: p, result: null, message: p.message })}
              >
                <CalendarCog />
                Plan
              </Button>
            </li>
          ))}
        </ul>
      )}

      {planDialog && (
        <PlanActionsDialog
          studentId={studentId}
          plan={planDialog.plan}
          result={planDialog.result}
          message={planDialog.message}
          studentName={studentName}
          onClose={() => setPlanDialog(null)}
        />
      )}

      {panelBatch && (
        <BatchActionPanel
          studentId={studentId}
          batch={panelBatch}
          activeFlow={activeFlow}
          carryRequestedIds={new Set(openItems.filter(i => i.carryRequested).map(i => i.id))}
          onClose={() => setPanelBatch(null)}
          onCompleted={ids => setJustDone(prev => new Set([...prev, ...ids]))}
          onDone={() => {
            setPanelBatch(null)
            router.refresh()
          }}
        />
      )}

      {released.length > 0 && (
        <ReleasedBlock
          studentId={studentId}
          batches={released}
          activeFlowId={activeFlowId}
          isPending={isPending}
          startTransition={startTransition}
        />
      )}
    </div>
  )
}

/**
 * Ödevin satırı: üç rolün ortak cümlesi ve gerekiyorsa plan sonucu.
 *
 * MİNİ 06: planın VERİLEN toplamı devir ve çıkarmayla azalmaz, kapanış
 * sonucu sonradan değişmez. Cümle bugünkü işi anlatır; ikisi ayrışınca
 * plan sonucu ayrıca yazılır, ayrışmadıkça aynı sayılar tekrar edilmez.
 */
function PublishedRow({ batch, summary }: { batch: PublishedBatch; summary: WorkSummary }) {
  const { plan, result } = batch
  const closed = plan?.status === 'closed'
  const planLine =
    result && (closed || result.carried > 0 || result.released > 0)
      ? `Plan sonucu: ${planResultLine(closed ? result : { ...result, pendingApproval: 0 }, dueOf(batch))}`
      : null
  const stillOpen = plan?.status === 'open' && !!plan.dueAt && new Date(plan.dueAt) < new Date() && summary.overdue === 0

  return (
    <HomeworkBatchRow
      title={batch.title}
      dueDate={batch.dueDate}
      summary={summary}
      copySummary
      detail={batch.detail}
      note={batch.description}
      footer={
        (planLine || stillOpen) && (
          <>
            {planLine}
            {closed && (
              <Badge variant="neutral">Kapandı{plan.closedAt ? ` · ${formatDueDateTime(null, plan.closedAt)}` : ''}</Badge>
            )}
            {stillOpen && <Badge variant="warning">Teslim geçti · açık</Badge>}
          </>
        )
      }
    />
  )
}

/**
 * Yayınlanan ödevin sağ işlem paneli (M1.0-01 §4.2–4.3).
 *
 * Görevler'deki onay paneliyle AYNI bileşen (BulkItemDrawer): açık
 * çalışmaların hepsi seçili gelir, öğretmen istemediklerini çıkarır.
 * Her düğme yalnız kendisine UYGUN seçili çalışmaları sayar:
 *
 *   onayla              — onay bekleyen (öğrenci teslim etmiş)
 *   tamamlandı işaretle — bekleyen (öğrenci teslim etmemiş); kaynak
 *                         'teacher_manual', öğrenci teslimi uydurulmaz
 *   aktif yükten çıkar  — açık olan her çalışma; silinmez
 */
function BatchActionPanel({
  studentId,
  batch,
  activeFlow,
  carryRequestedIds,
  onClose,
  onCompleted,
  onDone,
}: {
  studentId: string
  batch: PublishedBatch
  activeFlow: FlowRef | null
  carryRequestedIds: Set<string>
  onClose: () => void
  /** Onaylanan ya da elle tamamlanan çalışmalar; kart iyimser güncellensin. */
  onCompleted: (ids: string[]) => void
  onDone: () => void
}) {
  const inCurrentWeek = !!activeFlow && batch.weeklyFlowId === activeFlow.id
  const open = batch.items.filter(i => OPEN_STATUSES.has(i.status))
  const statusById = new Map(open.map(i => [i.id, i.status]))
  const completedCount = batch.items.filter(i => i.status === 'completed').length

  const items: BulkDrawerItem[] = open.map(i => ({
    id: i.id,
    primary: [i.sectionTitle, itemLabel(i)].filter(Boolean).join(' · '),
    group: { course: i.course ?? 'Diğer', bookId: i.bookId ?? '', book: i.bookTitle ?? 'Kitap' },
    badge:
      i.status === 'pending_approval'
        ? { label: 'Teslim edildi', variant: 'info' }
        : { label: 'Bekliyor', variant: 'neutral' },
    // Onay bekleyen çalışmada kaydedilecek gün görünür (Revize 2.0.1 §2).
    meta:
      (i.status === 'pending_approval' ? studiedDayLabel(studiedDay(i.studiedOn, i.submittedAt)) : null) ??
      (i.submittedAt ? formatRelativeTime(i.submittedAt) : null),
  }))

  return (
    <BulkItemDrawer
      key={batch.id}
      title={batch.title ?? 'Ödev'}
      description={`Son teslim: ${formatDueDateTime(batch.dueDate, batch.dueAt)}`}
      items={items}
      footnote={
        open.length === 0
          ? 'Bu ödevde açık çalışma kalmadı.'
          : [
              completedCount > 0
                ? `${completedCount} çalışma zaten tamamlandı; listede gösterilmiyor.`
                : null,
              carryTargetNote(activeFlow),
              open.some(i => i.status === 'pending')
                ? 'Tamamlandı işaretlenen çalışma işaretlendiği günle kaydedilir; teslim günü geçtiyse teslim günüyle.'
                : null,
            ]
              .filter(Boolean)
              .join(' ')
      }
      actions={[
        {
          key: 'approve',
          label: n => `${n} çalışmayı onayla`,
          icon: Check,
          eligible: id => statusById.get(id) === 'pending_approval',
          dateLabel: 'Çalışma gününü düzelt',
          run: async (ids, _reason, date) => {
            const res = await approveItemsAction(studentId, ids, date)
            if (res.error) return { error: res.error }
            onCompleted(ids)
            return { message: `${res.count ?? ids.length} çalışma onaylandı.`, undo: { studentId, undoId: res.undoId } }
          },
        },
        {
          key: 'complete',
          label: n => `${n} çalışmayı tamamlandı işaretle`,
          icon: CheckCheck,
          variant: 'outline',
          eligible: id => statusById.get(id) === 'pending',
          run: async ids => {
            const res = await completeItemsManuallyAction(studentId, ids)
            if (res.error) return { error: res.error }
            onCompleted(ids)
            return {
              undo: { studentId, undoId: res.undoId },
              message: `${res.count ?? ids.length} çalışma öğretmen tarafından tamamlandı olarak işaretlendi.`,
            }
          },
        },
        {
          key: 'release',
          label: n => `${n} çalışmayı aktif yükten çıkar`,
          icon: Archive,
          variant: 'outline',
          reasonLabel: 'Aktif yükten çıkarma nedeni',
          run: async (ids, reason) => {
            const res = await releaseItemsAction(studentId, ids, reason)
            if (res.error) return { error: res.error }
            return {
              undo: { studentId, undoId: res.undoId },
              message: `${res.count ?? ids.length} çalışma aktif yükten çıkarıldı; kayıtlar silinmedi.`,
            }
          },
        },
        ...carryActions({
          studentId,
          activeFlow,
          eligibleCurrent: id => !inCurrentWeek && statusById.get(id) === 'pending',
          eligibleNext: id => statusById.get(id) === 'pending' && !carryRequestedIds.has(id),
        }),
      ]}
      onClose={onClose}
      onDone={onDone}
    />
  )
}

/**
 * TÜM AÇIK ÇALIŞMALAR — İz V2 R03.
 *
 * Tek yerden: hangi haftadan geldiği, teslim edilip edilmediği ve üç
 * eylem (bu haftaya / gelecek haftaya devret, aktif yükten çıkar). Panel
 * aynı BulkItemDrawer: açıldığında hepsi seçili, öğretmen istisnaları
 * çıkarır — tekil, seçili ve tüm işler aynı yerden.
 */
function OpenWorkPanel({
  studentId,
  openWork,
  onClose,
  onDone,
}: {
  studentId: string
  openWork: OpenWork
  onClose: () => void
  onDone: () => void
}) {
  const { items: open, activeFlow, flows } = openWork
  const flowById = new Map(flows.map(f => [f.id, f]))
  const byId = new Map(open.map(i => [i.id, i]))

  const items: BulkDrawerItem[] = open.map(i => ({
    id: i.id,
    primary: [i.sectionTitle, itemLabel(i)].filter(Boolean).join(' · '),
    secondary: `${flowShortLabel(i.flowId ? flowById.get(i.flowId) : null)} · ${i.bookTitle ?? i.batchTitle ?? 'Ödev'}`,
    badge:
      i.status === 'pending_approval'
        ? { label: 'Onaya gönderildi', variant: 'info' }
        : i.carryRequested
          ? { label: 'Gelecek haftaya', variant: 'neutral' }
          : { label: 'Yapılmadı', variant: 'warning' },
    meta: i.submittedAt ? formatRelativeTime(i.submittedAt) : null,
  }))

  return (
    <BulkItemDrawer
      title="Açık çalışmalar"
      description="Tüm haftalardan teslim edilmemiş ve onay bekleyen işler. En eski hafta üstte."
      items={items}
      footnote={carryTargetNote(activeFlow)}
      actions={[
        ...carryActions({
          studentId,
          activeFlow,
          eligibleCurrent: id => {
            const i = byId.get(id)
            return !!i && i.status === 'pending' && i.flowId !== activeFlow?.id
          },
          eligibleNext: id => {
            const i = byId.get(id)
            return !!i && i.status === 'pending' && !i.carryRequested
          },
        }),
        {
          key: 'release',
          label: n => `${n} çalışmayı aktif yükten çıkar`,
          icon: Archive,
          variant: 'outline',
          reasonLabel: 'Aktif yükten çıkarma nedeni',
          run: async (ids, reason) => {
            const res = await releaseItemsAction(studentId, ids, reason)
            if (res.error) return { error: res.error }
            return {
              undo: { studentId, undoId: res.undoId },
              message: `${res.count ?? ids.length} çalışma aktif yükten çıkarıldı; kayıtlar silinmedi, yeniden aktifleştirilebilir.`,
            }
          },
        },
      ]}
      onClose={onClose}
      onDone={onDone}
    />
  )
}

/**
 * Aktif yükten çıkarılmış ödevler — GÖRÜNÜR ama ayrı ve kapalı.
 *
 * Belgenin iki şartı burada birleşiyor: kayıt kaybolmayacak
 * (raporlanabilirlik) ama aktif borç gibi de görünmeyecek. Blok bu
 * yüzden hem var hem varsayılan kapalı.
 */
function ReleasedBlock({
  studentId,
  batches,
  activeFlowId,
  isPending,
  startTransition,
}: {
  studentId: string
  batches: PublishedBatch[]
  activeFlowId: string | null
  isPending: boolean
  startTransition: (fn: () => void) => void
}) {
  const [open, setOpen] = useState(false)

  function restore(batchId: string) {
    if (!activeFlowId) return
    startTransition(async () => {
      const res = await restoreToActiveLoadAction(studentId, batchId, activeFlowId)
      if (res?.error) {
        toast.error(res.error)
        return
      }
      toast.success('Ödev yeniden aktifleştirildi; son teslim aktif haftadan alındı.')
    })
  }

  return (
    <section className="rounded-lg border bg-card">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50"
      >
        <Archive className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 text-sm font-medium">
          Aktif yükten çıkarılanlar
        </span>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
          {batches.length} ödev
        </span>
        {open ? (
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
        )}
      </button>

      {open && (
        <div className="border-t">
          <ul className="divide-y">
            {batches.map(batch => (
              <li key={batch.id} className="flex items-start gap-3 px-3 py-1">
                <div className="min-w-0 flex-1">
                  <HomeworkBatchRow
                    title={batch.title}
                    dueDate={batch.dueDate}
                    // ARŞİVLENMİŞ ÖDEV "GECİKMİŞ" DEĞİLDİR: aktif
                    // borçtan çıkarmanın amacı tam olarak buydu. Özet
                    // cümlesi verilmiyor; tarih ve plan sonucu tarihçe
                    // olarak duruyor.
                    detail={batch.detail}
                    note={batch.description}
                    footer={
                      <>
                        {batch.result && `Plan sonucu: ${planResultLine(batch.result, dueOf(batch))}`}
                        <Badge variant="neutral">Aktif yükten çıkarıldı</Badge>
                      </>
                    }
                  />
                </div>
                {activeFlowId && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={isPending}
                    onClick={() => restore(batch.id)}
                    className="mt-3 shrink-0"
                    title="Yeniden Aktifleştir"
                  >
                    <RotateCcw />
                    <span className="sr-only sm:not-sr-only">Yeniden Aktifleştir</span>
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {!activeFlowId && (
            <p className="border-t px-4 py-3 text-xs text-muted-foreground">
              Yeniden aktifleştirmek için açık bir Haftalık Akış gerekir — ödev o
              akışın son teslimini miras alır, eski tarihi geri gelmez.
            </p>
          )}
        </div>
      )}
    </section>
  )
}
