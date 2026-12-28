import { loadCourseLayout } from '@/lib/academic-tasks-load'
import { compareForReview, reviewCourseName, reviewCourses } from '@/lib/homework-review-order'
import type { Metadata } from 'next'
import { StudentLoginSection } from './student-login-section'
import { studentLoginConfigured } from '@/lib/student-login'
import { InterventionSection } from './intervention-section'
import { singleResult } from '@/lib/data-result'
import Link from 'next/link'
import { StudyTimeCard } from '@/components/shared/study-time-card'
import { loadStudentFocus } from '@/lib/student-focus'
import { APP_TIME_ZONE, compareHomeworkItems, todayDateString } from '@/lib/homework-status'
import { loadWeekTrails } from '@iz/shared/loaders/week-trails'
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
  CircleAlert,
  ClipboardList,
  ArrowRight,
} from 'lucide-react'
import { getTeacherContext } from '@/lib/workspace'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { studentOverviewTabBySlug } from '@/components/nav-config'
import { AssignBookDialog } from './assign-book-dialog'
import { InviteList, type InviteListRow } from './invite-list'
import { deriveInviteStatus } from '@/lib/invite-status'
import { loadAssignableBooks } from '@/lib/assignable-books'
import { EmptyState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { COUNTER_LABEL } from '@/lib/homework-status'
import { APPROVAL_ITEM_SELECT, groupApprovals, type ApprovalItemRow } from '@iz/shared/loaders/teacher-approvals'
import { SubmissionList } from '../../submission-list'
import { Section } from '@/components/shared/section'
import { PublishedHomeworkList } from './published-homework-list'
import { loadOpenWork } from '@/lib/open-homework'
import { loadPlanMessage } from '@/lib/plan-message'
import { loadHomeworkPlans } from '@/lib/homework-plan-load'
import { planDisplayTitle, planResult } from '@/lib/homework-plan'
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
  summarizeProtectionPool,
  summarizeResourcePlan,
  type FlowSummaryItem,
  type ResourceSummaryItem,
} from '@/lib/student-overview'
import { formatUnitCount } from '@/lib/unit-labels'
import { calculateFlowPace, deliverySilence } from '@/lib/weekly-flow'
import { ThisWeekCard, type ThisWeekView } from '@/components/shared/this-week-card'
import { studentDetailNeeds, type StudentDetailTab } from '@/lib/student-detail-needs'
import { formatPercent } from '@/lib/format'
import { sectionWithPart, type SectionWithPart } from '@/lib/section-label'
import { BookPlanLine } from '@/components/shared/book-plan-strip'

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
    .select('id, full_name, email, phone, grade_level, exam_type, status, profile_id')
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
    { data: inviteRows },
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
    focus,
    courseLayoutMap,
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
              books(title, subject, tracking_mode),
              student_book_assignments(scope_id),
              book_sections(title, order_index, book_parts(title)),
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
          .select(APPROVAL_ITEM_SELECT)
          .eq('workspace_id', workspaceId)
          .eq('status', 'pending_approval')
          .eq('homework_batches.student_id', studentId)
          .order('submitted_at', { ascending: true })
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
    need.inventory || need.homeworkBatches ? loadStudentScopes(supabase, { workspaceId, studentId }) : Promise.resolve([]),
    need.inventory ? loadWorkspaceScopes(supabase, { workspaceId }) : Promise.resolve([]),
    tab ? Promise.resolve(null) : loadStudentFocus(studentId),
    need.homeworkBatches ? loadCourseLayout(supabase, { studentId }) : new Map(),
  ])
  const courses = reviewCourses(studentScopes, courseLayoutMap)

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


  // ============================================================
  // "BU HAFTA" (R7/02 §1)
  // ============================================================
  // Hesaplar lib/weekly-flow.ts'te; sayfa yalnız veriyi topluyor.
  // Tempo eşikleri burada YAZILMIYOR — aynı bant Haftalık Akış
  // ekranında da gösteriliyor ve iki yerde ayrı yazılsaydı aynı öğrenci
  // iki ekranda iki farklı bant alırdı.
  const weekOperation = weekOperationRes.data
  const now = new Date()
  const approvalGroups = groupApprovals((pendingApprovalItems ?? []) as unknown as ApprovalItemRow[], 'student')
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
        previouslyCompleted: scope.previousUnits,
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

  // Onay bekleyen iş kendi bölümünde; burada kalan sinyallerin en önemlisi.
  const attention = buildWeeklyFocus({
    studentId,
    pendingApproval: 0,
    overdue: overdueSummary?.overdue_items ?? 0,
    pool: poolSummary,
    resources: resourceSummary,
  })[0]
  const today = todayDateString(now)
  const trail = tab ? null : ((await loadWeekTrails(supabase, workspaceId, now, studentId))?.get(studentId) ?? null)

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
        trackingMode: b.trackingMode,
        scope: resolvePlanScope(b),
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
  // Yalnız süresi dolmamış eski e-posta davetleri (iptal edilebilsin diye).
  const activeInvites = invites.filter(i => deriveInviteStatus(i) === 'active')

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6 md:p-8">
      {/* Genel bakışta başlık yok: öğrencinin adı ve "Ödev ver" hemen üstteki
          şeritte (layout). Panelde sekmenin adı yazılır. */}
      {tab && <PageHeader title={tab.label} />}

      {/* GENEL BAKIŞ YALNIZ ÜÇ SORU CEVAPLAR (web-ux-plan §7.2): bu hafta
          nasıl, dikkat isteyen ne, son ne oldu. Konu akışı, kitap planı ve
          tekrar bekleyen konular "Akademik" başlığında; sayaç kutuları bu
          haftanın kartını tekrar ediyordu. Verisi olmayan kart çizilmez.
          ÖZEL NOTLARIN KENDİSİ BURADA YAZILMAZ: ekran paylaşılırken görünür. */}
      {!tab && (
        <>
          <ThisWeekCard studentId={studentId} view={thisWeek} now={now} trail={trail} today={today} />

          {approvalGroups.length > 0 && (
            <Section title="Onayınızı bekliyor" variant="card">
              <SubmissionList groups={approvalGroups} showStudent={false} now={now.getTime()} />
            </Section>
          )}

          {attention && (
            <Section title="Dikkat isteyen" variant="card">
              <Link href={attention.href ?? `/teacher/students/${studentId}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm font-medium hover:bg-accent">
                {attention.text}
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </Section>
          )}

          {focus?.available && (
            <Section title="Çalışma süresi" variant="card">
              <StudyTimeCard report={focus} />
            </Section>
          )}

          {academicTrail.length > 0 && (
            <Section title="Son hareketler" variant="card">
              <ol className="divide-y">
                {academicTrail.map(entry => (
                  <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-3">
                    <p className="text-sm">
                      {entry.text}
                      {entry.detail && <span className="text-muted-foreground">{` · ${entry.detail}`}</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {entry.kind === 'homework' && 'teslim '}
                      {new Date(entry.date).toLocaleDateString('tr-TR', { timeZone: APP_TIME_ZONE, day: 'numeric', month: 'long' })}
                    </p>
                  </li>
                ))}
              </ol>
            </Section>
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
                                <BookPlanLine
                                  startDate={item.scope.startDate}
                                  targetEndDate={item.scope.targetEndDate}
                                  totalUnits={item.scope.totalUnits}
                                  completedUnits={item.scope.completedUnits}
                                  previouslyCompleted={item.scope.previousUnits}
                                  trackingMode={item.trackingMode}
                                />
                              </div>
                              <div className="flex shrink-0 items-center gap-3">
                                {/* Yüksek seviyeli ilerleme oranı (§4.3):
                                    plan detayı değil, tek bir yüzde. */}
                                <span className="text-xs tabular-nums text-muted-foreground">
                                  {formatPercent(item.scope.percentage)}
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
            {approvalGroups.length > 0 && (
              <Section
                title={COUNTER_LABEL.pendingApproval}
                description={`${pendingApprovalItems?.length} çalışma gönderildi, onayınızı bekliyor.`}
                variant="card"
              >
                <SubmissionList groups={approvalGroups} showStudent={false} now={now.getTime()} />
              </Section>
            )}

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
                        books: Nested<{ title: string; subject: string | null; tracking_mode: string }>
                        student_book_assignments: Nested<{ scope_id: string | null }>
                        book_sections: Nested<SectionWithPart & { order_index: number | null }>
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
                          sectionTitle: sectionWithPart(one(i.book_sections)),
                          orderIndex: one(i.book_tests)?.order_index ?? null,
                        }))
                    )
                    return {
                      id: batch.id,
                      title: plan ? planDisplayTitle(plan) : batch.title,
                      plan,
                      result,
                      message: plan ? (planMessages[plan.id] ?? null) : null,
                      dueDate: batch.due_date,
                      dueAt: (batch.due_at as string | null) ?? null,
                      description: batch.description,
                      detail,
                      status: batch.status,
                      weeklyFlowId: (batch.weekly_flow_id as string | null) ?? null,
                      // Sağ panel: ders, kitap, kitabın kendi sırası (Revize 4.1 D4).
                      items: items
                        .map((i) => ({
                          i,
                          key: {
                            scopeId: one(i.student_book_assignments)?.scope_id ?? null,
                            subject: one(i.books)?.subject ?? null,
                            bookId: i.book_id,
                            bookTitle: one(i.books)?.title ?? null,
                            sectionOrderIndex: one(i.book_sections)?.order_index ?? null,
                            unitOrderIndex: one(i.book_tests)?.order_index ?? null,
                          },
                        }))
                        .sort((a, b) => compareForReview(courses)(a.key, b.key))
                        .map(({ i, key }) => ({
                          id: i.id,
                          status: i.status,
                          bookId: i.book_id,
                          course: reviewCourseName(key, courses),
                          bookTitle: key.bookTitle,
                          trackingMode: one(i.books)?.tracking_mode ?? null,
                          sectionTitle: sectionWithPart(one(i.book_sections)),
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
          {/* TEK GİRİŞ: öğrencinin ve velinin hesabını öğretmen açar
              (kullanıcı adı + PIN). E-postalı davet bağlantısı kaldırıldı;
              iki yol yan yana kafa karıştırıyordu. Ayar eksikse sessizce
              başka yola düşülmez, açıkça söylenir. */}
          {studentLoginConfigured() ? (
            <StudentLoginSection studentId={studentId} studentName={student.full_name} />
          ) : (
            <Section title="Öğrenci ve veli girişi">
              <div className="rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm">
                Kullanıcı adı + PIN girişi bu sunucuda yapılandırılmamış
                (STUDENT_LOGIN_SECRET / STUDENT_LOGIN_EMAIL_DOMAIN). Yönetici
                ayarı tamamlayınca öğrenci ve veli girişlerini buradan
                oluşturabilirsiniz.
              </div>
            </Section>
          )}

          {activeInvites.length > 0 && (
            <Section
              title="Eski davet bağlantıları"
              description="Yeni davet bağlantısı oluşturulmuyor; giriş artık kullanıcı adı + PIN ile. Süresi dolmamış eski bağlantıyı iptal edebilirsiniz."
            >
              <InviteList studentId={studentId} invites={activeInvites} />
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
