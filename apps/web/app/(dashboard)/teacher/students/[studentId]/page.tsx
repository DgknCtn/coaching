import type { Metadata } from 'next'
import { StudentLoginSection } from './student-login-section'
import { studentLoginConfigured } from '@/lib/student-login'
import { InterventionSection } from './intervention-section'
import { singleResult } from '@/lib/data-result'
import Link from 'next/link'
import { compareHomeworkItems, isOverdue } from '@/lib/homework-status'
import { buildHomeworkDetail, type HomeworkDetailItem } from '@/lib/homework-detail'
import {
  AcademicNotesPanel,
  type AcademicNote,
  type StudentDayNote,
} from './academic-notes-panel'
import { notFound, redirect } from 'next/navigation'
import {
  Plus,
  BookOpen,
  ClipboardList,
  Users,
  FileText,
  Pencil,
  CircleCheck,
  CircleAlert,
  Hourglass,
  UserRound,
  History,
  Crosshair,
  StickyNote,
  ArrowRight,
} from 'lucide-react'
import { getTeacherContext } from '@/lib/workspace'
import { formatRelativeTime } from '@/lib/student-attention'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { studentOverviewTabBySlug } from '@/components/nav-config'
import { AssignBookDialog } from './assign-book-dialog'
import { InviteList, type InviteListRow } from './invite-list'
import { deriveInviteStatus } from '@/lib/invite-status'
import { loadAssignableBooks } from '@/lib/assignable-books'
import { InviteDialog } from './invite-dialog'
import { PendingApprovalList } from './pending-approval-list'
import { EmptyState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { MetricTiles } from '@/components/shared/metric-tiles'
import { COUNTER_LABEL, OVERDUE_HINT } from '@/lib/homework-status'
import { Section } from '@/components/shared/section'
import { PublishedHomeworkList } from './published-homework-list'
import { loadOpenWork } from '@/lib/open-homework'
import { loadPlanMessage } from '@/lib/plan-message'
import { loadHomeworkPlans } from '@/lib/homework-plan-load'
import { planDisplayTitle, planResult } from '@/lib/homework-plan'
import { ProtectionPoolCard, ResourcePlanCard } from '@/components/shared/r5-summary-cards'
import { loadBookMap } from '@/lib/book-map'
import {
  groupByScope,
  loadStudentScopes,
  loadWorkspaceScopes,
  UNASSIGNED_SCOPE_KEY,
} from '@/lib/student-scopes'
import { bookPlanStatusLabel } from '@/lib/resource-plan'
import { resolvePlanScope } from '@/lib/plan-scope'
import { calculatePlanPace } from '@/lib/plan-pace'
import { bookPlanGroup } from '@/lib/resource-plan'
import { buildProtectionPool } from '@/lib/protection-pool'
import {
  buildAcademicTrail,
  buildWeeklyFocus,
  summarizeAcademicFlowByScope,
  summarizeProtectionPool,
  summarizeResourcePlan,
  type FlowSummaryItem,
  type ResourceSummaryItem,
} from '@/lib/student-overview'
import { formatUnitCount } from '@/lib/unit-labels'
import { calculateFlowPace, deliverySilence } from '@/lib/weekly-flow'
import { ThisWeekCard, type ThisWeekView } from '@/components/shared/this-week-card'
import { AcademicFlowCard } from '@/components/shared/academic-flow-card'
import { studentDetailNeeds, type StudentDetailTab } from '@/lib/student-detail-needs'

export const metadata: Metadata = { title: 'Genel Bakış' }

export const dynamic = 'force-dynamic'

/** Supabase iç içe select'i tek kayıt için de dizi tipinde çözebiliyor. */
type Nested<T> = T | T[] | null
function one<T>(value: Nested<T>): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value
}

export default async function StudentDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ studentId: string }>
  // ?sekme= — Kitaplar / Yayınlanan Ödevler / Veliler / Öğretmen Hafızası.
  // Değer YOKSA özet gösterilir; tanınmayan değer de özete düşer.
  searchParams: Promise<{ sekme?: string }>
}) {
  const { studentId } = await params
  const sekme = (await searchParams).sekme

  // ESKİ BAĞLANTI KIRILMIYOR (R7/05 §8): Durum Bildirimleri Haftalık
  // Akış'ın alt sekmesi oldu. `?sekme=durum` taşıyan kayıtlı linkler ve
  // tarayıcı geçmişi özete düşseydi kullanıcı aradığı ekranı bulamadan
  // "kaldırılmış" sanırdı.
  if (sekme === 'durum') {
    redirect(`/teacher/students/${studentId}/haftalik-akis?sekme=bildirim`)
  }

  const tab = studentOverviewTabBySlug(sekme)
  // YALNIZ AÇIK SEKMENİN VERİSİ (B13): eşleme lib/student-detail-needs.ts'te.
  // Çekilmeyen sorgu boş sonuç döner; aşağıdaki hesaplar zaten `?? []` ile
  // boşu karşılıyor ve o blok bu sekmede çizilmiyor.
  const need = studentDetailNeeds((tab?.slug ?? null) as StudentDetailTab)
  const skip = Promise.resolve({ data: null, error: null })
  const { supabase, workspaceId, activeTerm } = await getTeacherContext()

  const { data: student } = await supabase
    .from('students')
    .select('id, full_name, email, phone, grade_level, exam_type, notes, status, profile_id')
    .eq('id', studentId)
    .eq('workspace_id', workspaceId)
    .single()

  if (!student || student.status === 'archived') notFound()

  // Buradan sonraki sorguların hiçbiri diğerinin sonucuna ihtiyaç duymuyor;
  // sıralı beklemek sayfa açılışına doğrudan 10 gidiş-dönüş ekliyordu.
  // Tek dalgada çalışırlar — dönen veriler ve aşağıdaki hesaplar aynı.
  //
  // Tek incelik: "atanabilir kitaplar" listesi bookProgress'e göre
  // FİLTRELENİYOR ama sorgusu ondan bağımsız. Bu yüzden sorgu paralel
  // çalışır, eleme sonuçlar geldikten sonra yapılır (aşağıda).
  const [
    { data: homeworkBatches },
    { data: pendingApprovalItems },
    { data: parentLinks },
    { data: inviteRows },
    { data: weeklySummary },
    { data: pendingApprovalSummary },
    { data: overdueSummary },
    weekOperationRes,
    { data: lastSubmittedRows },
    { data: academicNoteRows },
    { data: dayNoteRows },
    { data: flowRows },
    { data: contactRows },
    { data: openWorkRows },
    { data: overrideRows },
    r5Books,
    studentScopes,
    workspaceScopes,
  ] = await Promise.all([
    // student_book_progress_view SORGUSU BURADAN KALKTI (R7 §4.4):
    // yalnız 'active' atamaları döndürdüğü için envanteri eksik
    // gösteriyordu. Kitaplar paneli de, atanabilir kitap elemesi de artık
    // r5Books'tan (loadBookMap, dört durum) besleniyor; görünümün kendisi
    // dashboard ve veli ekranları için olduğu gibi duruyor.
    //
    // Durum bildirimi sorguları BURADAN KALKTI: panel Haftalık Akış'a
    // taşındı ve veriyi orası çekiyor. Bırakılsalardı her Genel Bakış
    // açılışında hiç okunmayan iki sorgu çalışırdı.
    need.homeworkBatches
      ? supabase
          .from('homework_batches')
          .select(`
            id, title, description, due_date, due_at, status, weekly_flow_id, plan_id,
            homework_items(
              id, status, book_id, section_id, submitted_at, studied_on, carried_to_item_id,
              books(title, tracking_mode),
              book_sections(title, order_index),
              book_tests(order_index, title)
            )
          `)
          .eq('student_id', studentId)
          .eq('workspace_id', workspaceId)
          // ARŞİVLENMİŞ ÖDEV DE ÇEKİLİYOR (R7-06.01). Belge: *"Ödev geçmiş
          // listede kaybolmaz; raporlanabilir durumda kalır."* Aktif yükten
          // çıkarılan ödev listeden silinmiyor, ayrı ve kapalı bir blokta
          // yaşıyor — bu yüzden süzgeç 'active' yerine iki durumu kapsıyor.
          .in('status', ['active', 'archived'])
          .order('due_date', { ascending: false })
          .limit(20)
      : skip,
    need.pendingApprovalItems
      ? supabase
          .from('homework_items')
          .select(`
            id, book_id, homework_batch_id,
            books(title, tracking_mode),
            book_sections(title, order_index),
            book_tests(title, order_index, page_start),
            homework_batches!inner(student_id, workspace_id, title, due_date)
          `)
          .eq('status', 'pending_approval')
          .eq('homework_batches.student_id', studentId)
          .eq('homework_batches.workspace_id', workspaceId)
      : skip,
    need.parentsAndInvites
      ? supabase
          .from('parent_student_links')
          .select('id, relationship_type, status, parent_profile_id, profiles(full_name, email)')
          .eq('student_id', studentId)
          .eq('workspace_id', workspaceId)
          .neq('status', 'removed')
      : skip,
    // Davet geçmişi: "gönderdim mi, açık mı, kabul edildi mi?" sorusunun
    // arayüzdeki tek cevabı. Son 10 kayıt yeter — eskisi arşiv değeri taşımaz.
    need.parentsAndInvites
      ? supabase
          .from('invitations')
          .select('id, role, status, expires_at, created_at, accepted_at, invited_email')
          .eq('student_id', studentId)
          .eq('workspace_id', workspaceId)
          .order('created_at', { ascending: false })
          .limit(10)
      : skip,
    need.overviewCounters
      ? supabase
          .from('student_weekly_homework_summary_view')
          .select('*')
          .eq('student_id', studentId)
          .eq('workspace_id', workspaceId)
          .maybeSingle()
      : skip,
    // "Onay Bekleyen" ve "Süresi Geçen" hafta penceresinden BAĞIMSIZ sayılır.
    // weeklySummary yalnız bu haftaya düşen batch'leri görür; oysa yukarıdaki
    // pendingApprovalItems listesi (ve /teacher/tasks) tüm haftaları kapsıyor.
    // 017 bu düzeltmeyi dashboard'a uygulamıştı, bu sayfa atlanmıştı — sayaç
    // "2" derken altındaki liste 5 satır gösterebiliyordu.
    need.overviewCounters
      ? supabase
          .from('student_pending_approval_view')
          .select('pending_approval_items')
          .eq('student_id', studentId)
          .eq('workspace_id', workspaceId)
          .maybeSingle()
      : skip,
    need.overviewCounters
      ? supabase
          .from('student_overdue_homework_view')
          .select('overdue_items')
          .eq('student_id', studentId)
          .eq('workspace_id', workspaceId)
          .maybeSingle()
      : skip,
    // "BU HAFTA" bloğu (R7/02 §1). DASHBOARD İLE AYNI SATIR: ikinci bir
    // hesap yazılsaydı öğretmen listede bir sayı, öğrenciye girince
    // başka bir sayı görürdü.
    //
    // TÜM SATIR (B13 aşama 0): Müdahale bölümü aynı satırın tamamını
    // (durum ve gerekçe için) AYRICA sorguluyordu — aynı öğrenci için
    // operasyon görünümüne ikinci bir gidiş. Artık bir kez okunuyor ve
    // bölüme hatasıyla birlikte veriliyor (aşağıda singleResult).
    need.weekOperation
      ? supabase
          .from('teacher_student_operation_view')
          .select('*')
          .eq('student_id', studentId)
          .eq('workspace_id', workspaceId)
          .maybeSingle()
      : skip,
    // Son gönderim anı: "3+ gündür yeni teslim yok" sinyalinin girdisi.
    // Ölçüt ÖĞRENCİNİN GÖNDERİMİ (submitted_at), onay değil — 081'in
    // düzelttiği hatanın aynısı buraya da sızabilirdi.
    need.overviewCounters
      ? supabase
          .from('homework_items')
          .select('submitted_at, homework_batches!inner(student_id, workspace_id)')
          .eq('homework_batches.student_id', studentId)
          .eq('homework_batches.workspace_id', workspaceId)
          .not('submitted_at', 'is', null)
          .order('submitted_at', { ascending: false })
          .limit(1)
      : skip,
    // Akademik Not (R6-07). RLS gereği bu sorgu yalnız eğitmen oturumunda
    // satır döndürür; öğrenci/veli için politika tanımlı değildir.
    need.notes
      ? supabase
          .from('academic_notes')
          .select('id, note_text, pinned, created_at, profiles(full_name)')
          .eq('student_id', studentId)
          .eq('workspace_id', workspaceId)
          .order('created_at', { ascending: false })
          .limit(100)
      : skip,
    // ÖĞRENCİNİN GÜN NOTLARI (R8 §13 · 101).
    //
    // Hafıza kronolojik olmak zorunda ve o haftanın en iyi anlatıcısı
    // çoğu zaman öğrencinin kendi cümlesi. Öğretmen bu satırları OKUR,
    // yazamaz ve silemez — 101'de öğretmen için yalnız SELECT politikası
    // var; arayüzdeki salt okunurluk o kararın görünür yüzü.
    need.notes
      ? supabase
          .from('student_day_notes')
          .select('id, note_date, note_text')
          .eq('student_id', studentId)
          .eq('workspace_id', workspaceId)
          .order('note_date', { ascending: false })
          .limit(100)
      : skip,
    // R5.5: üç özet kartın verisi. Hepsi opsiyoneldir — R5 verisi olmayan
    // öğrencide boş döner ve kartlar nötr boş durum gösterir (OG-07).
    need.topicSignals
      ? supabase
          .from('student_curriculum_items')
          .select('topic_id, scope_id, start_date, end_date, passed_at, topics(name), academic_scopes(name)')
          .eq('student_id', studentId)
          .eq('workspace_id', workspaceId)
      : skip,
    need.topicSignals
      ? supabase
          .from('student_topic_contact_view')
          .select('topic_id, last_contact_date, last_contact_source, last_contact_amount')
          .eq('student_id', studentId)
          .eq('workspace_id', workspaceId)
      : skip,
    need.topicSignals
      ? supabase
          .from('student_topic_open_work_view')
          .select('topic_id, open_items')
          .eq('student_id', studentId)
          .eq('workspace_id', workspaceId)
      : skip,
    need.topicSignals
      ? supabase
          .from('student_topic_overrides')
          .select('topic_id, keep_active')
          .eq('student_id', studentId)
          .eq('workspace_id', workspaceId)
      : skip,
    // Kaynak Planı özeti kapsam-duyarlı olmalı: Plan % ana göstergedir
    // (OG-04), o da hedef kapsamından hesaplanır.
    need.bookMap
      ? loadBookMap(supabase, {
          workspaceId,
          studentId,
          statuses: ['active', 'pending', 'paused', 'completed'],
        })
      : Promise.resolve([]),
    // Ders/kapsam listesi Akademik Kapsam'dan gelir, kitaplardan DEĞİL
    // (R7 §7). Kaynağı olmayan alan da görünmek zorunda.
    need.inventory ? loadStudentScopes(supabase, { workspaceId, studentId }) : Promise.resolve([]),
    need.inventory ? loadWorkspaceScopes(supabase, { workspaceId }) : Promise.resolve([]),
  ])

  const academicNotes: AcademicNote[] = ((academicNoteRows ?? []) as unknown as {
    id: string
    note_text: string
    pinned: boolean
    created_at: string
    profiles: Nested<{ full_name: string | null }>
  }[]).map(row => ({
    id: row.id,
    note_text: row.note_text,
    pinned: row.pinned,
    created_at: row.created_at,
    author_name: one(row.profiles)?.full_name ?? null,
  }))

  // Sinyal için sayılar — İÇERİK DEĞİL (R7/02 §4). `note_text` bu
  // sayfada artık hiçbir yerde render edilmiyor; Genel Bakış yalnız
  // "kaç not, kaçı önemli, en son ne zaman" diyor.
  //
  // Sorgu METNİ hâlâ çekiyor çünkü AYNI dizi `?sekme=not` panelini de
  // besliyor. Server component yalnız RENDER ETTİĞİNİ istemciye
  // gönderir: panel açık değilken metin tarayıcıya hiç inmez.
  const studentDayNotes: StudentDayNote[] = ((dayNoteRows ?? []) as unknown as {
    id: string
    note_date: string
    note_text: string
  }[]).map(row => ({
    id: row.id,
    note_date: row.note_date,
    note_text: row.note_text,
  }))

  const lastAcademicNote = academicNotes[0] ?? null
  const pinnedNoteCount = academicNotes.filter(n => n.pinned).length

  // ============================================================
  // "BU HAFTA" (R7/02 §1)
  // ============================================================
  // Hesaplar lib/weekly-flow.ts'te; sayfa yalnız veriyi topluyor.
  // Tempo eşikleri burada YAZILMIYOR — aynı bant Haftalık Akış
  // ekranında da gösteriliyor ve iki yerde ayrı yazılsaydı aynı öğrenci
  // iki ekranda iki farklı bant alırdı.
  const weekOperation = weekOperationRes.data
  const now = new Date()
  const lastSubmittedAt =
    (lastSubmittedRows?.[0]?.submitted_at as string | null | undefined) ?? null

  // İz V2 R03: tüm açık çalışmalar (20 parti sınırı olmadan) + hafta etiketleri.
  const openWork = need.homeworkBatches
    ? await loadOpenWork(supabase, { workspaceId, studentId })
    : null
  // Mini 05/06: kartlar Ödev Planı'nın başlığını ve sonucunu gösterir;
  // mesaj plan başına (güncel teslimle) — yalnız açık planlar için.
  const plans = need.homeworkBatches ? await loadHomeworkPlans(supabase, { workspaceId, studentId }) : []
  const planById = new Map(plans.map((p) => [p.id, p]))
  const planMessages: Record<string, string> = {}
  for (const plan of plans.filter((p) => p.status === 'open').slice(0, 10)) {
    const text = await loadPlanMessage(supabase, {
      workspaceId,
      studentId,
      studentName: student.full_name,
      plan,
    })
    if (text) planMessages[plan.id] = text
  }

  const thisWeek: ThisWeekView = {
    flowId: (weekOperation?.weekly_flow_id as string | null) ?? null,
    total: Number(weekOperation?.weekly_total ?? 0),
    submitted: Number(weekOperation?.weekly_submitted ?? 0),
    percent: Number(weekOperation?.weekly_submitted_percent ?? 0),
    // "BU HAFTA" KARTI AKIŞ KAPSAMLI SAYAR (R7-06.05).
    //
    // Önceden `approval_pending_count` okunuyordu ve o sayaç 017'de
    // BİLİNÇLİ olarak hafta-bağımsız yapılmıştı — Dashboard kartı ile
    // /teacher/tasks listesinin farklı sayı göstermesi sorununu çözmek
    // için. O karar doğruydu, yeri yanlıştı: aktif haftada 1 çalışma
    // onay beklerken kart "2 çalışma onay bekliyor" diyordu, ikinci
    // kayıt kapanmış bir haftadandı. Bir haftanın özeti, haftadan
    // bağımsız bir sayacı gösteremez.
    //
    // Global sayaç YERİNDE DURUYOR ve Görevler ekranı onu okumaya devam
    // ediyor (belge: *"Eski haftadan kalan onay kuyruğu global Görevler
    // ekranında görünmeye devam edebilir; fakat Bu Hafta özetine
    // karışmamalı."*).
    approvalPending: Number(weekOperation?.weekly_pending_approval ?? 0),
    nextContactAt: (weekOperation?.next_contact_at as string | null) ?? null,
    nextContactKind: (weekOperation?.next_contact_kind as 'ders' | 'kocluk' | null) ?? null,
    lastSubmittedAt,
    silence: deliverySilence({
      lastDeliveryAt: lastSubmittedAt ? new Date(lastSubmittedAt) : null,
      now,
    }),
    pace: (() => {
      if (!weekOperation?.flow_due_at) return null
      const p = calculateFlowPace({
        totalUnits: Number(weekOperation.weekly_total ?? 0),
        deliveredUnits: Number(weekOperation.weekly_submitted ?? 0),
        firstPublishedAt: weekOperation.first_published_at
          ? new Date(weekOperation.first_published_at as string)
          : null,
        dueAt: new Date(weekOperation.flow_due_at as string),
        now,
      })
      return p
        ? { startingPerDay: p.startingPerDay, requiredPerDay: p.requiredPerDay, band: p.band }
        : null
    })(),
  }

  // ============================================================
  // R5.5 — üç özet kartın verisi
  //
  // Hesaplama lib/student-overview.ts'te; burası yalnız satırları
  // biçime çevirir. R5 verisi yoksa hepsi boş döner ve kartlar nötr
  // boş durum gösterir; ekran kırılmaz (OG-07).
  // ============================================================
  const flowItems: FlowSummaryItem[] = (
    (flowRows ?? []) as unknown as {
      topic_id: string
      scope_id: string
      start_date: string
      end_date: string
      passed_at: string | null
      topics: Nested<{ name: string }>
      academic_scopes: Nested<{ name: string }>
    }[]
  ).map(r => ({
    topicId: r.topic_id,
    topicName: one(r.topics)?.name ?? 'Konu',
    scopeId: r.scope_id,
    scopeName: one(r.academic_scopes)?.name ?? 'Kapsam',
    startDate: r.start_date,
    endDate: r.end_date,
    passed: r.passed_at !== null,
  }))

  // R7/02 §2: TEK ders değil, YEDİSİ birden. Eski özet
  // (summarizeAcademicFlow) diğer dersleri yalnız sayıyordu.
  const flowScopes = summarizeAcademicFlowByScope(flowItems)

  // MÜFREDAT BİRİKMESİ — §3'ün "hafif hesabı".
  //
  // Ölçüt kitabın ham içeriği DEĞİL, öğretmenin VERDİĞİ ve hâlâ açık
  // duran iş: `student_topic_open_work_view` tam olarak bunu sayıyor
  // (pending + pending_approval kalemler, konu bazında). Belge: *"Bir
  // konuda kitapta 12 test olması, öğretmenin 12 testin tamamını
  // istemesi anlamına gelmez."*
  //
  // Yalnız AKIŞTAKİ konular sayılıyor: akışa hiç girmemiş bir konudaki
  // açık iş "müfredat birikmesi" değildir, sıradan ödevdir.
  const flowTopicIds = new Set(flowItems.map(i => i.topicId))
  const backlogTopicIds = new Set(
    ((openWorkRows ?? []) as { topic_id: string; open_items: number }[])
      .filter(r => r.open_items > 0 && flowTopicIds.has(r.topic_id))
      .map(r => r.topic_id)
  )

  const resourceSummary = summarizeResourcePlan(
    (r5Books as Awaited<ReturnType<typeof loadBookMap>>).map<ResourceSummaryItem>(b => {
      const scope = resolvePlanScope(b)
      // Tempo hesabı lib/plan-pace.ts'te: aynı kural Kaynak Planı
      // ekranında da kullanılıyor, burada ikinci kez yazılsaydı aynı
      // kaynak iki ekranda farklı tempo gösterirdi.
      const pace = calculatePlanPace({
        startDate: scope.startDate,
        targetEndDate: scope.targetEndDate,
        totalUnits: scope.totalUnits,
        completedUnits: scope.completedUnits,
        trackingMode: b.trackingMode,
      })
      return {
        bookId: b.bookId,
        title: b.title,
        group: bookPlanGroup(b.status),
        planPercentage: scope.percentage,
        bookPercentage: scope.bookPercentage,
        // Sunum alanları (özet hesabına girmez): tablo satırındaki rozet ve
        // kapsam metni. Birim adı kaynağın takip türünden gelir.
        role: b.role,
        status: b.status,
        scopeLabel: formatUnitCount(scope.totalUnits, b.trackingMode),
        isMain: b.role === 'ana_calisma',
        paceKey: pace.phraseKey,
        hasCurriculumBacklog: b.sections.some(
          s => s.topicId !== null && backlogTopicIds.has(s.topicId)
        ),
      }
    })
  )

  // Havuz, akıştaki konularla sınırlıdır (KH-17) — detay ekranıyla aynı kural.
  const contactByTopic = new Map(
    (
      (contactRows ?? []) as {
        topic_id: string
        last_contact_date: string
        last_contact_source: string
        last_contact_amount: number
      }[]
    ).map(r => [r.topic_id, r])
  )
  const openByTopic = new Map(
    ((openWorkRows ?? []) as { topic_id: string; open_items: number }[]).map(r => [
      r.topic_id,
      r.open_items,
    ])
  )
  const overrideByTopic = new Map(
    ((overrideRows ?? []) as { topic_id: string; keep_active: boolean }[]).map(r => [
      r.topic_id,
      r.keep_active,
    ])
  )

  const poolSummary = summarizeProtectionPool(
    buildProtectionPool(
      [...new Map(flowItems.map(f => [f.topicId, f])).values()].map(f => {
        const contact = contactByTopic.get(f.topicId)
        return {
          topicId: f.topicId,
          topicName: f.topicName,
          scopeId: f.scopeId,
          scopeName: f.scopeName,
          lastContactDate: contact?.last_contact_date ?? null,
          lastContactSource:
            (contact?.last_contact_source as 'homework' | 'lesson' | 'self_study' | null) ?? null,
          lastContactAmount: Number(contact?.last_contact_amount ?? 0),
          openWorkCount: Number(openByTopic.get(f.topicId) ?? 0),
          keepActive: overrideByTopic.get(f.topicId) === true,
          bookTitles: [],
        }
      })
    ).map(r => ({
      topicId: r.topicId,
      topicName: r.topicName,
      daysSinceContact: r.daysSinceContact,
    }))
  )

  // Son Akademik İz ve Bu Hafta Odak: ikisi de SAYFANIN ZATEN ÇEKTİĞİ
  // kümelerden türer, yeni sorgu yoktur (lib/student-overview.ts).
  const academicTrail = buildAcademicTrail({
    // `note_text` GEÇİLMİYOR: Son Akademik İz bir OLAY kaydı, metin
    // alıntısı değil (R7/02 §4). Fonksiyonun imzası da onu kabul
    // etmiyor — metin buraya geri sızamasın diye.
    notes: academicNotes.map(n => ({
      id: n.id,
      pinned: n.pinned,
      created_at: n.created_at,
      author_name: n.author_name,
    })),
    // Gün notu İZE DE DÜŞER ama yine metin olarak değil, OLAY olarak:
    // bu blok bir olay kaydı (R7/02 §4). Metni Öğrenci Hafızası
    // panelinde okunuyor.
    dayNotes: studentDayNotes.map(n => ({ id: n.id, note_date: n.note_date })),
    // AKTİF YÜKTEN ÇIKARILMIŞ ÖDEV İZDE GÖRÜNMEZ (R7-06.01). Sorgu
    // artık arşivlenenleri de çekiyor (geçmiş listesi için), ama "Son
    // Akademik İz" öğrencinin GÜNCEL akışını anlatıyor: öğretmenin
    // takipten çıkardığı bir ödevi "son olan şey" diye göstermek,
    // çıkarma işlemini geri alıyormuş gibi olurdu.
    homework: (homeworkBatches ?? []).filter(b => b.status === 'active').map(batch => {
      const items = (batch.homework_items as unknown as { status: string }[]) ?? []
      return {
        id: batch.id,
        title: batch.title,
        due_date: batch.due_date,
        itemCount: items.length,
        completedCount: items.filter(i => i.status === 'completed').length,
      }
    }),
  })

  const weeklyFocus = buildWeeklyFocus({
    studentId,
    pendingApproval: pendingApprovalSummary?.pending_approval_items ?? 0,
    overdue: overdueSummary?.overdue_items ?? 0,
    pool: poolSummary,
    resources: resourceSummary,
  })

  // ============================================================
  // Kaynak envanteri (R7 §4.4)
  //
  // AKTİF/BEKLİYOR AYRIMI GÖRÜNÜRLÜKTEN BAĞIMSIZDIR: bekleyen kaynak
  // envanterden kaybolmaz, ilgili ders/kapsam altında "Bekliyor"
  // etiketiyle görünür. Durum değişimi yalnız PLAN durumunu değiştirir,
  // bu listedeki görünürlüğü değil.
  //
  // Öğrenciden kaynak kaldırılırsa ilişki 'archived' olur ve envanterden
  // çıkar (removeBookAssignmentAction); geçmiş kayıtlar korunur.
  //
  // İlerleme yüzdesi hedef kapsamından okunur (resolvePlanScope): hedef
  // yalnız birkaç bölümse "kitabın tamamına göre %12" demek yanıltıcı
  // olurdu. Ayrıntı yine Kaynak Planı'nın ve kitap detayının işi.
  const inventoryGroups = groupByScope(
    (r5Books as Awaited<ReturnType<typeof loadBookMap>>).map(b => {
      const group = bookPlanGroup(b.status)
      return {
        scopeId: b.scopeId,
        assignmentId: b.assignmentId,
        bookId: b.bookId,
        title: b.title,
        publisher: b.publisher,
        levelExam: b.levelExam ?? b.examType,
        curriculumProgram: b.curriculumProgram,
        percentage: resolvePlanScope(b).percentage,
        statusLabel: bookPlanStatusLabel(b.status),
        badge: (group === 'active'
          ? 'success'
          : group === 'pending'
          ? 'warning'
          : 'neutral') as 'success' | 'warning' | 'neutral',
      }
    }),
    studentScopes
  )

  // Atanabilir kitap listesi Kaynak Planı ekranıyla ORTAK yükleyiciden gelir;
  // iki ekran aynı listeyi göstermek zorunda (lib/assignable-books.ts).
  // ATANMIŞ KİTAP LİSTESİ r5Books'TAN OKUNUR, bookProgress'ten DEĞİL:
  // o görünüm yalnız 'active' atamaları döner ve R7'den beri yeni kaynak
  // 'pending' açılıyor. bookProgress kullanılsaydı bekleyen bir kaynak
  // "atanabilir" görünür, ikinci atama denemesi de (student_id, book_id,
  // term) tekillik kısıtına takılırdı.
  // Yalnız Kitaplar sekmesinde: önceden her açılışta, diğer sorgular
  // bittikten SONRA ayrı bir gidiş-dönüş olarak çalışıyordu.
  const availableBooks = need.inventory
    ? await loadAssignableBooks(supabase, {
        workspaceId,
        termId: activeTerm?.id ?? null,
        assignedBookIds: (r5Books as Awaited<ReturnType<typeof loadBookMap>>).map(b => b.bookId),
        studentId,
      })
    : []

  const hasAccount = !!student.profile_id

  const invites: InviteListRow[] = (
    (inviteRows ?? []) as {
      id: string
      role: string
      status: string
      expires_at: string
      created_at: string
      accepted_at: string | null
      invited_email: string | null
    }[]
  ).map(r => ({
    id: r.id,
    role: r.role === 'student' ? 'student' : 'parent',
    status: r.status,
    expiresAt: r.expires_at,
    createdAt: r.created_at,
    acceptedAt: r.accepted_at,
    invitedEmail: r.invited_email,
    createdByName: null,
  }))

  // "Yeni link eskisini iptal eder" uyarısı yalnız gerçekten açık davet
  // varken gösterilmeli; süresi dolmuş bir davet uyarıyı hak etmez.
  const hasPendingInvite = (role: 'student' | 'parent') =>
    invites.some(i => i.role === role && deriveInviteStatus(i) === 'active')

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6 md:p-8">
      <PageHeader
        // AD VE SINIF BURADA DEĞİL (067): çalışma masasının üst şeridinde,
        // sekmelerle birlikte duruyor ve gezinme boyunca yerinde kalıyor.
        // Burada kalan tek kimlik bilgisi İLETİŞİM — o şeride sığmayan ve
        // yalnız bu ekranda işe yarayan kısım.
        //
        // Geri düğmesi kaldırıldı: "Genel Bakış" artık bir sekme, listeye
        // dönüş yolu sol menüdeki "Öğrenciler".
        title={tab ? tab.label : 'Genel Bakış'}
        // İLETİŞİM VE EYLEMLER YALNIZ GENEL BAKIŞ'TA.
        //
        // Kitaplar / Ödevler / Durum / Veliler / Not ayrı rota değil, bu
        // sayfanın `?sekme=` varyantları. Aşağıdaki özet blokları zaten
        // `{!tab && ...}` ile korunuyordu ama başlık korunmuyordu: koç
        // hangi panele geçerse geçsin "Genel Bakış" başlığını ve
        // Düzenle / Rapor / Ödev Ver düğmelerini görmeye devam ediyordu.
        // Bir panelin başında o panelle ilgisi olmayan üç düğme durması,
        // hangisinin neye ait olduğunu okunamaz kılıyor.
        subtitle={
          tab
            ? undefined
            : [student.email, student.phone].filter(Boolean).join(' · ') || undefined
        }
        // Akış / Kaynak Planı / Koruma / Rapor üstteki sekme şeridinde;
        // başlıkta yalnız bu ekranın kendi eylemleri kalıyor.
        action={
          tab ? undefined : (
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                render={<Link href={`/teacher/students/${studentId}/edit`} />}
              >
                <Pencil />
                Düzenle
              </Button>
              <Button
                size="sm"
                variant="outline"
                render={<Link href={`/teacher/students/${studentId}/report`} />}
              >
                <FileText />
                Rapor
              </Button>
              <Button
                size="sm"
                render={<Link href={`/teacher/students/${studentId}/homework/new`} />}
              >
                <Plus />
                Ödev Ver
              </Button>
            </div>
          )
        }
      />

      {/* ÖZET YALNIZ GENEL BAKIŞ'TA (068): bir panel seçiliyken sayaçları,
          nabız kartlarını ve akademik izi de çizmek, kullanıcıyı aradığı
          panele ulaşmak için her seferinde aynı bloğun altına kaydırmaya
          zorlardı. Panelin bağlamı zaten üstteki şeritte. */}
      {!tab && (
        <>
      {/* BU HAFTA — sayfanın BİRİNCİ ve en güçlü operasyon bloğu
          (R7/02 §1). Belgenin tespiti: "Bu Hafta bilgisi ilk ve baskın
          blok değil." Öğretmenin bir öğrenciye girerken ilk sorusu bu;
          altındaki sayaç şeridi ve nabız kartları ikinci sırada. */}
      <ThisWeekCard studentId={studentId} view={thisWeek} now={now} />

      {weeklySummary && (
        <MetricTiles
          className="xl:grid-cols-5"
          metrics={[
            {
              label: COUNTER_LABEL.assigned,
              value: weeklySummary.assigned_tests ?? 0,
              icon: ClipboardList,
            },
            {
              label: COUNTER_LABEL.completed,
              value: weeklySummary.completed_tests ?? 0,
              tone: 'success',
              icon: CircleCheck,
            },
            {
              label: COUNTER_LABEL.pending,
              value: weeklySummary.pending_tests ?? 0,
              tone: 'warning',
              icon: UserRound,
            },
            // R6-10: sayaçlar Görevler'i BU ÖĞRENCİYE daraltarak açar.
            // Global sayaçlar (dashboard) öğrenci parametresi taşımaz.
            {
              label: COUNTER_LABEL.pendingApproval,
              value: pendingApprovalSummary?.pending_approval_items ?? 0,
              tone: 'info',
              icon: Hourglass,
              href: `/teacher/tasks?filter=approval&student=${studentId}`,
            },
            {
              label: COUNTER_LABEL.overdue,
              value: overdueSummary?.overdue_items ?? 0,
              tone: 'destructive',
              icon: CircleAlert,
              hint: OVERDUE_HINT,
              href: `/teacher/tasks?filter=overdue&student=${studentId}`,
            },
          ]}
        />
      )}

      {/* R5.5: üç sistemin nabzı. Mevcut R4 operasyon sayaçları
          (yukarıda) AYRI KATMANDIR ve bu bloktan etkilenmez (OG-09). */}
      {/* Akademik Akış artık AYRI ve GENİŞ bir blok: yedi ders iki
          sütunda okunuyor (§2). Eski üçlü kart şeridinde tek dersin
          "şu an / yaklaşan" ikilisine sıkışmıştı. */}
      {/* AKADEMİK AKIŞ VE KAYNAK PLANI YAN YANA (R7/02 hedef ekran).

          İkisi aynı soruyu iki eksenden cevaplıyor: akış "müfredatta
          neredeyiz", kaynak planı "hedeflenen süreye göre neredeyiz".
          Alt alta dizildiklerinde öğretmen birini görmek için diğerini
          kaydırıp geçmek zorundaydı; karşılaştırma tam da yan yana
          okununca oluyor.

          Dar ekranda tek sütuna iner — kartların ikisi de kendi içinde
          zaten iki sütunlu. */}
      <div className="grid gap-4 lg:grid-cols-2">
        <AcademicFlowCard studentId={studentId} scopes={flowScopes} />
        <ResourcePlanCard studentId={studentId} resources={resourceSummary} />
      </div>

      {/* KORUMA HAVUZU ALT SIRADA: yukarıdaki ikisi "bu hafta ne
          yapmalı" sorusuna, havuz "neyi unutuyoruz" sorusuna bakıyor.
          İkincisi daha yavaş bir sinyal. */}
      <ProtectionPoolCard studentId={studentId} pool={poolSummary} />

      {/* ÖĞRETMEN HAFIZASI — YALNIZ SİNYAL, İÇERİK YOK (R7/02 §4).

          Burada eskiden notun METNİ duruyordu (`line-clamp-2` ile iki
          satır). Belge bunu açıkça kaldırıyor: *"Genel Bakışta not
          içeriği görünmez. Yalnız '3 not · 1 önemli not · son güncelleme
          4 gün önce' gibi sinyal gösterilir. Notları aç bilinçli aksiyon
          ister. Böylece Meet/Zoom ekran paylaşımı güvenli kalır."*

          Öğretmen bir öğrenciyle ekran paylaşırken Genel Bakış'ı açmak
          zorunda; o anda kendi özel notunun iki satırının ekranda
          olması, notu yazarken yaptığı varsayımı bozuyordu.

          Not yoksa BURASI HİÇ GÖRÜNMEZ — sistem uyarı veya görev
          üretmez (R6-07 kabul #49 ile aynı ilke). */}
      {academicNotes.length > 0 && (
        <Link
          href={`/teacher/students/${studentId}?sekme=not`}
          className="flex items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3 transition-colors hover:bg-accent"
        >
          <div className="flex items-center gap-2">
            <StickyNote className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <p className="text-sm">
              <span className="font-medium">Öğretmen Hafızası</span>
              <span className="text-muted-foreground">
                {' · '}
                {academicNotes.length} not
                {pinnedNoteCount > 0 && ` · ${pinnedNoteCount} önemli not`}
                {lastAcademicNote &&
                  ` · son güncelleme ${formatRelativeTime(lastAcademicNote.created_at)}`}
              </span>
            </p>
          </div>
          <span className="shrink-0 text-xs text-muted-foreground">Notları aç →</span>
        </Link>
      )}

      {/* Son Akademik İz + Bu Hafta Odak.
          İkisi de mevcut veriden türer: iz notlar ve ödevlerden, odak ise
          onay bekleyen / süresi geçen / havuz / plan sinyallerinden. Hiçbir
          sinyal yoksa ilgili blok HİÇ GÖSTERİLMEZ — sistem görev uydurmaz
          (R6-07 kabul #49 ile aynı ilke). */}
      {(academicTrail.length > 0 || weeklyFocus.length > 0) && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          {academicTrail.length > 0 && (
            <section className="rounded-xl border bg-card p-4">
              <div className="mb-3 flex items-start gap-2.5">
                <span
                  aria-hidden
                  className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"
                >
                  <History className="size-3.5" />
                </span>
                <div>
                  <h2 className="text-sm font-medium">Son Akademik İz</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Son çalışmalar ve akademik notlar
                  </p>
                </div>
              </div>

              <ol className="space-y-3">
                {academicTrail.map(entry => (
                  <li key={entry.id} className="flex gap-3">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary/60" />
                    <div className="min-w-0">
                      <p className="text-sm">{entry.text}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {new Date(entry.date).toLocaleDateString('tr-TR', {
                          day: 'numeric',
                          month: 'long',
                        })}
                        {entry.detail ? ` · ${entry.detail}` : ''}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {weeklyFocus.length > 0 && (
            <section className="rounded-xl border bg-card p-4">
              <div className="mb-3 flex items-start gap-2.5">
                <span
                  aria-hidden
                  className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"
                >
                  <Crosshair className="size-3.5" />
                </span>
                <div>
                  <h2 className="text-sm font-medium">Bu Hafta Odak</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Mevcut sinyallerden çıkan başlıklar
                  </p>
                </div>
              </div>

              <ul className="space-y-2">
                {weeklyFocus.map(item => (
                  <li key={item.id}>
                    {item.href ? (
                      <Link
                        href={item.href}
                        className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-muted"
                      >
                        <span className="min-w-0 truncate">{item.text}</span>
                        <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
                      </Link>
                    ) : (
                      <span className="block px-2 py-1.5 text-sm">{item.text}</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

        </>
      )}

      {/* MÜDAHALE (B16): genel bakışta, özet bloklarının hemen altında —
          "bu öğrenci için ne yapıyorum" sorusu öğrenciye girilince ilk
          bakılan yer. Kendi verisini çekiyor (intervention-section.tsx). */}
      {!tab && (
        <InterventionSection
          studentId={studentId}
          workspaceId={workspaceId}
          operationRow={singleResult(weekOperationRes, 'intervention.operation_row')}
        />
      )}

      {/* PANELLER ARTIK ÜST ŞERİTTE (068).
          Burada bir TabsList vardı ve seçim client state'te tutuluyordu:
          hangi sekmede olduğun paylaşılamıyor, yer imlenemiyor, geri
          tuşuyla gezilemiyordu. Sekmeler çalışma masasının şeridine
          taşındı (student-tabs.tsx), seçim ?sekme= ile URL'de. */}
      {/* ============================================================
          KİTAPLAR = ÖĞRENCİ KAYNAK ENVANTERİ (R7 §4)

          Ekran "Bu öğrencinin hangi kaynakları var?" sorusunu yanıtlar.
          Plan YÖNETMEZ: tempo, rol, hedef tarih, hedef kapsam ve haftalık
          çalışma sinyali Kaynak Planı'na aittir (§4.3).

          İKİ DÜZELTME:

          1) ENVANTER ARTIK EKSİK DEĞİL (§4.4). Panel
             student_book_progress_view'dan besleniyordu ve o görünüm
             `WHERE sba.status = 'active'` süzüyor; bu yüzden Bekliyor
             durumundaki kaynaklar ekrandan KAYBOLUYORDU. Aynı öğrencinin
             Kaynak Planı'nda 7 bekleyen kaynak dururken Kitaplar 4 kaynak
             gösteriyordu. Artık veri r5Books'tan (loadBookMap, dört durum)
             geliyor — görünüm değiştirilmedi, çünkü dashboard ve veli
             ekranları için 'active' süzgeci doğru.

          2) DERS/KAPSAM GRUPLARI (§4.1). Liste kitaplardan türemiyor;
             öğrencinin akademik kapsamından okunuyor. Kaynağı olmayan alan
             da "0 kaynak · Kaynak atanmadı" olarak görünüyor.
          ============================================================ */}
      {tab?.slug === 'kitaplar' && (
          <Section
            title="Kaynak envanteri"
            action={
              activeTerm && availableBooks.length > 0 ? (
                <AssignBookDialog
                  studentId={studentId}
                  books={availableBooks}
                  scopes={workspaceScopes}
                />
              ) : undefined
            }
          >
            {inventoryGroups.length === 0 ? (
              <div className="rounded-lg border bg-card">
                <EmptyState
                  icon={BookOpen}
                  title="Henüz kitap atanmamış"
                  description={
                    activeTerm && availableBooks.length > 0
                      ? 'Kitap eklemek için "Kitap Ata" butonunu kullanın.'
                      : !activeTerm
                      ? 'Önce aktif bir dönem oluşturun.'
                      : 'Bu dönemdeki tüm kitaplar atanmış.'
                  }
                />
              </div>
            ) : (
              <div className="space-y-4">
                {inventoryGroups.map(group => (
                  <section key={group.key} className="rounded-lg border bg-card">
                    <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold">{group.label}</h3>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {group.items.length === 0
                            ? '0 kaynak · Kaynak atanmadı'
                            : `${group.items.length} kaynak`}
                        </p>
                      </div>
                      {activeTerm &&
                        availableBooks.length > 0 &&
                        group.key !== UNASSIGNED_SCOPE_KEY && (
                          <AssignBookDialog
                            studentId={studentId}
                            books={availableBooks}
                            scopes={workspaceScopes}
                            defaultScopeId={group.key}
                          />
                        )}
                    </header>

                    {group.items.length === 0 ? (
                      <p className="flex items-center gap-2 px-4 py-3 text-xs text-warning-foreground">
                        <CircleAlert className="size-3.5 shrink-0" aria-hidden />
                        Bu alan öğrenci kapsamına dâhil ancak henüz kaynak atanmadı.
                      </p>
                    ) : (
                      <ul className="divide-y">
                        {group.items.map(item => (
                          <li key={item.assignmentId}>
                            <Link
                              href={`/teacher/students/${studentId}/books/${item.bookId}?from=kitaplar`}
                              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-3 transition-colors hover:bg-muted/40"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium">{item.title}</p>
                                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                                  {[item.publisher, item.levelExam, item.curriculumProgram]
                                    .filter(v => v && v !== 'Belirtilmedi')
                                    .join(' · ') || '—'}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-3">
                                {/* Yüksek seviyeli ilerleme oranı (§4.3):
                                    plan detayı değil, tek bir yüzde. */}
                                <span className="text-xs tabular-nums text-muted-foreground">
                                  %{item.percentage}
                                </span>
                                <Badge variant={item.badge}>{item.statusLabel}</Badge>
                              </div>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                ))}
              </div>
            )}
          </Section>
      )}

      {tab?.slug === 'odevler' && (
          <div className="space-y-8">
            <PendingApprovalList
              studentId={studentId}
              items={(pendingApprovalItems ?? []).map((item) => ({
                id: item.id,
                book_id: item.book_id ?? null,
                homework_batch_id: item.homework_batch_id,
                books: item.books as unknown as { title: string } | null,
                // order_index'ler ödev içi sıralama için (R7-06.07);
                // liste kendi sırasını bu alanlardan kuruyor.
                book_sections: item.book_sections as unknown as {
                  title: string
                  order_index: number | null
                } | null,
                book_tests: item.book_tests as unknown as {
                  title: string
                  order_index: number | null
                  page_start: number | null
                } | null,
              }))}
            />

            <Section
              title="Ödevler"
              action={
                <Button
                  size="sm"
                  variant="outline"
                  render={<Link href={`/teacher/students/${studentId}/homework/new`} />}
                >
                  <Plus />
                  Ödev Ver
                </Button>
              }
            >
              {!homeworkBatches?.length ? (
                <div className="rounded-lg border bg-card">
                  <EmptyState
                    icon={ClipboardList}
                    title="Henüz ödev yok"
                    description="Bu öğrenciye ödev vererek takip etmeye başlayın."
                    action={{
                      label: 'Ödev Ver',
                      href: `/teacher/students/${studentId}/homework/new`,
                    }}
                  />
                </div>
              ) : (
                /* R7-06.01: liste artık işlem taşıyor (tekil + toplu
                   "Aktif Yükten Çıkar"), bu yüzden seçim durumu
                   istemcide. Satır gövdesi ve detay hesabı DEĞİŞMEDİ —
                   aynı `HomeworkBatchRow` ve `buildHomeworkDetail`. */
                <PublishedHomeworkList
                  studentId={studentId}
                  activeFlowId={thisWeek.flowId}
                  openWork={openWork}
                  studentName={student.full_name}
                  standaloneTaskPlans={plans.filter(
                    (p) => p.status === 'open' && !p.batchId
                  ).map((p) => ({ ...p, message: planMessages[p.id] ?? null }))}
                  batches={homeworkBatches.map((batch) => {
                    // Supabase iç içe select'i tek kaydı da dizi tipinde
                    // çözebiliyor; okurken tekile indiriyoruz.
                    const allItems =
                      (batch.homework_items as unknown as {
                        id: string
                        status: string
                        book_id: string | null
                        section_id: string | null
                        submitted_at: string | null
                        studied_on: string | null
                        carried_to_item_id: string | null
                        books: Nested<{ title: string; tracking_mode: string }>
                        book_sections: Nested<{ title: string; order_index: number | null }>
                        book_tests: Nested<{ order_index: number; title: string | null }>
                      }[]) ?? []
                    // M1.0-01 §4: aktif ödevde kalem bazlı "aktif yükten
                    // çıkar" yapılabiliyor. Çıkarılan (cancelled) kalem
                    // aktif ödevin sayısına ve detayına girmez; arşivdeki
                    // ödev ise tarihçe olarak tüm kalemleriyle görünür.
                    const items =
                      batch.status === 'archived'
                        ? allItems
                        : allItems.filter((i) => i.status !== 'cancelled')
                    // İz V2 R03: devredilen kalem de 'cancelled' — ama aktif
                    // yükten çıkarılmadı, başka haftaya taşındı. Ayrı sayılır.
                    const carriedCount = allItems.filter((i) => i.carried_to_item_id).length
                    const releasedCount = allItems.length - items.length - carriedCount
                    // MİNİ 06: VERİLEN toplam iptal edilenleri DÜŞMEZ. Testte
                    // devirden sonra ilk plan 2/6 → 2/4 görünüyordu. Kapanmış
                    // planda kapanış sonucu gösterilir; sonraki tamamlamalar
                    // onu yükseltmez.
                    const plan = batch.plan_id ? (planById.get(batch.plan_id as string) ?? null) : null
                    const result =
                      plan?.status === 'closed' && plan.closingResult
                        ? plan.closingResult
                        : planResult(
                            allItems.map((i) => ({ status: i.status, carriedToItemId: i.carried_to_item_id }))
                          )
                    const total = result.given
                    const completed = result.done
                    // R6-06: detay assignment_items'tan türetilir; ödev
                    // kaydında ayrı bir kopya metin tutulmaz.
                    //
                    // R7-06.07: sıra deterministik — önce bölüm, sonra
                    // test/sayfa numarası. Öğrencinin Ödevlerim ekranı
                    // ve kopyalanan ödev metni de aynı sırayı kullanıyor.
                    const detail = buildHomeworkDetail(
                      [...items]
                        .sort((a, b) =>
                          compareHomeworkItems(
                            {
                              sectionOrderIndex: one(a.book_sections)?.order_index ?? null,
                              unitOrderIndex: one(a.book_tests)?.order_index ?? null,
                            },
                            {
                              sectionOrderIndex: one(b.book_sections)?.order_index ?? null,
                              unitOrderIndex: one(b.book_tests)?.order_index ?? null,
                            }
                          )
                        )
                        .map<HomeworkDetailItem>((i) => ({
                          bookId: i.book_id,
                          bookTitle: one(i.books)?.title ?? null,
                          trackingMode: one(i.books)?.tracking_mode ?? null,
                          sectionId: i.section_id,
                          sectionTitle: one(i.book_sections)?.title ?? null,
                          orderIndex: one(i.book_tests)?.order_index ?? null,
                        }))
                    )
                    // R6-02: teslim gününün tamamı kullanılabilir. Gecikme
                    // kararı lib/homework-status.ts'ten gelir.
                    const batchOverdue =
                      isOverdue(batch.due_date) && items.some((i) => i.status === 'pending')
                    return {
                      id: batch.id,
                      title: plan ? planDisplayTitle(plan) : batch.title,
                      plan,
                      result,
                      message: plan ? (planMessages[plan.id] ?? null) : null,
                      dueDate: batch.due_date,
                      dueAt: (batch.due_at as string | null) ?? null,
                      description: batch.description,
                      completed,
                      total,
                      isOverdue: batchOverdue,
                      detail,
                      status: batch.status,
                      releasedCount,
                      carriedCount,
                      weeklyFlowId: (batch.weekly_flow_id as string | null) ?? null,
                      // Sağ panel kalemleri — sıra detaydakiyle aynı.
                      items: [...items]
                        .sort((a, b) =>
                          compareHomeworkItems(
                            {
                              sectionOrderIndex: one(a.book_sections)?.order_index ?? null,
                              unitOrderIndex: one(a.book_tests)?.order_index ?? null,
                            },
                            {
                              sectionOrderIndex: one(b.book_sections)?.order_index ?? null,
                              unitOrderIndex: one(b.book_tests)?.order_index ?? null,
                            }
                          )
                        )
                        .map((i) => ({
                          id: i.id,
                          status: i.status,
                          bookTitle: one(i.books)?.title ?? null,
                          trackingMode: one(i.books)?.tracking_mode ?? null,
                          sectionTitle: one(i.book_sections)?.title ?? null,
                          unitTitle: one(i.book_tests)?.title ?? null,
                          unitNumber: one(i.book_tests)?.order_index ?? null,
                          submittedAt: i.submitted_at,
                          studiedOn: i.studied_on ?? null,
                        })),
                    }
                  })}
                />
              )}
            </Section>
          </div>
      )}

      {/* Durum bildirimi paneli BURADAN KALKTI — Haftalık Akış >
          Durum Bildirimleri sekmesinde yaşıyor (R7/05 §8). Yukarıdaki
          redirect eski `?sekme=durum` bağlantılarını oraya taşıyor. */}

      {tab?.slug === 'veliler' && (
        <>
          {/* TEK GİRİŞ (143): öğrenciyi ve veliyi davet etmek = kullanıcı
              adı + PIN vermek. E-postalı davet düğmeleri yalnız PIN girişi
              yapılandırılmamışsa (yedek yol) görünür. */}
          {studentLoginConfigured() ? (
            <StudentLoginSection studentId={studentId} studentName={student.full_name} />
          ) : (
          <Section
            title="Veliler"
            action={
              <div className="flex items-center gap-2">
                {!hasAccount && (
                  <InviteDialog
                    studentId={studentId}
                    studentName={student.full_name}
                    inviteType="student"
                    hasPendingInvite={hasPendingInvite('student')}
                  />
                )}
                <InviteDialog
                  studentId={studentId}
                  studentName={student.full_name}
                  inviteType="parent"
                  hasPendingInvite={hasPendingInvite('parent')}
                />
              </div>
            }
          >
            {!parentLinks?.length ? (
              <div className="rounded-lg border bg-card">
                <EmptyState
                  icon={Users}
                  title="Bağlı veli yok"
                  description="Veli davet ederek takip sürecine dahil edin."
                />
              </div>
            ) : (
              <ul className="divide-y overflow-hidden rounded-lg border bg-card">
                {parentLinks.map((link) => {
                  const prof = link.profiles as unknown as {
                    full_name: string
                    email: string
                  } | null
                  return (
                    <li key={link.id} className="flex items-center justify-between gap-4 p-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted">
                          <span className="text-xs font-medium text-muted-foreground">
                            {(prof?.full_name ?? 'V').charAt(0).toUpperCase()}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {prof?.full_name ?? 'Davet bekleniyor'}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {prof?.email ?? ''}
                          </p>
                        </div>
                      </div>
                      <Badge variant={link.status === 'active' ? 'success' : 'neutral'}>
                        {link.status === 'active'
                          ? 'Aktif'
                          : link.status === 'invited'
                          ? 'Davet edildi'
                          : link.status}
                      </Badge>
                    </li>
                  )
                })}
              </ul>
            )}
          </Section>
          )}

          {invites.length > 0 && (
            <Section
              title="Davetler"
              description="Gönderilen davetlerin durumu. Açık bir daveti iptal ederseniz link hemen çalışmaz olur."
            >
              <InviteList studentId={studentId} invites={invites} />
            </Section>
          )}
        </>
      )}

      {tab?.slug === 'not' && (
          <Section
            title="Akademik Not / Öğrenci Hafızası"
            description="Derse başlarken hatırlamak istedikleriniz ve öğrencinin Haftam'da yazdığı gün notları. Sizin yazdıklarınız yalnız eğitmenlere görünür; hiçbiri veli panelinde yer almaz."
          >
            <AcademicNotesPanel
              studentId={studentId}
              notes={academicNotes}
              dayNotes={studentDayNotes}
              studentName={student.full_name}
            />
          </Section>
      )}
    </div>
  )
}
