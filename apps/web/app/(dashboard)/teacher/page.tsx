import type { Metadata } from 'next'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { getTeacherContext } from '@/lib/workspace'
import { loadPendingApprovals } from '@iz/shared/loaders/teacher-approvals'
import { loadWeekTrails } from '@iz/shared/loaders/week-trails'
import { STATUS_ORDER } from '@iz/shared/student-status'
import { loadStudentWorkloads, workloadOf } from '@iz/shared/loaders/student-workload'
import { noticeSignal, STATUS_THRESHOLDS } from '@/lib/student-status'
import { silentDaysFromRow, statusFromOperationRow, type OperationStatusRow } from '@/lib/operation-status'
import { APP_TIME_ZONE, localDateString, todayDateString } from '@/lib/homework-status'
import { formatSessionClock, formatSessionWeekdayLong } from '@/lib/service-structure'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/shared/page-header'
import { OnboardingChecklist } from '@/components/shared/onboarding-checklist'
import { CloseWorkspaceLink } from './close-workspace-link'
import { TrialBanner } from '@/components/shared/trial-banner'
import { QuotaNotice } from '@/components/shared/quota-notice'
import { Section } from '@/components/shared/section'
import { SectionUnavailable } from '@/components/shared/section-unavailable'
import { countResult, listResult, singleResult } from '@/lib/data-result'
import { evaluateQuota, trialDaysLeft } from '@/lib/plans'
import { pickTodayNotice } from '@/lib/today-notice'
import { GiveHomeworkMenu } from './give-homework-menu'
import { SubmissionList } from './submission-list'
import { StudentsTable, type DashboardRow } from './students-table'
import { StudentUpdates, type StudentUpdate } from './student-updates'
import { TodaySessions, type TodaySession } from './today-sessions'
import { PinRequestsCard } from './pin-requests-card'
import { StaleOverdueBanner } from './stale-overdue-banner'

export const metadata: Metadata = { title: 'Bugün' }

export const dynamic = 'force-dynamic'

/** 080 · teacher_student_operation_view — Dashboard'un tek kaynağı. */
type StudentRow = OperationStatusRow & {
  student_id: string
  student_full_name: string | null
  exam_type: string | null
  grade_level: string | null
  has_important_note: boolean | null
  next_contact_kind: 'ders' | 'kocluk' | null
  next_contact_participation: 'birebir' | 'grup' | null
  // 097 · akış kapsamlı
  weekly_planned_units: number | null
  // 103 · HAREKET SİNYALLERİ (R8 §15-§16)
  last_real_work_at: string | null
}

const todayFormatter = new Intl.DateTimeFormat('tr-TR', { timeZone: APP_TIME_ZONE, day: 'numeric', month: 'long', weekday: 'long' })

const shortDateFormatter = new Intl.DateTimeFormat('tr-TR', {
  timeZone: APP_TIME_ZONE,
  day: 'numeric',
  month: 'short',
})

/**
 * "Salı 20:14" / "18 Eyl 20:14" — güncelleme akışının zaman etiketi.
 *
 * Biçim BURADA üretiliyor, istemcide değil: saat dilimi APP_TIME_ZONE
 * üzerinden çözülmeli (sunucu UTC çalışıyor) ve öğretmenin makinesinin
 * dilimi notun yazıldığı saati kaydırmamalı.
 */
function formatNoteMoment(at: Date, now: Date): string {
  const clock = formatSessionClock(at)
  const withinWeek = now.getTime() - at.getTime() < 7 * 86_400_000
  return withinWeek
    ? `${formatSessionWeekdayLong(at)} ${clock}`
    : `${shortDateFormatter.format(at)} ${clock}`
}

/**
 * "Cuma 18:00" / "Bugün 20:00" / "24 Eyl 09:00" (§6).
 *
 * Bir hafta içindeki temaslar GÜN ADIYLA yazılıyor: "Cuma 18:00"
 * öğretmenin takviminde doğrudan bir yere oturur, "19.09 18:00" ise
 * zihinsel çeviri ister. Bir haftayı aşanlarda gün adı ayırt edici
 * olmaktan çıktığı için tarihe dönülüyor.
 */
function formatContactMoment(at: Date, now: Date): string {
  // SAAT DE GÜN ADI DA APP_TIME_ZONE ÜZERİNDEN. `toLocaleTimeString` ve
  // `getDay()` çalıştığı makinenin dilimini kullanır: sunucu UTC'de
  // olduğu için 20:00'deki bir görüşme dashboard'da 17:00 görünüyordu —
  // Görüşmeler ekranıyla üç saat fark.
  const time = formatSessionClock(at)
  if (localDateString(at) === localDateString(now)) return `Bugün ${time}`

  const days = Math.floor((at.getTime() - now.getTime()) / 86_400_000)
  if (days < 7) return `${formatSessionWeekdayLong(at)} ${time}`

  return `${shortDateFormatter.format(at)} ${time}`
}

/** Bugün'de en çok bu kadar teslim durur; gerisi Onaylar'da. */
const APPROVAL_ROWS = 5

export default async function TeacherDashboard() {
  const { supabase, workspaceId, activeTerm, profile, usage } = await getTeacherContext()

  // İLK DALGA — birbirinden bağımsız olan her şey aynı anda.
  //
  // Önceden lisans sorgusu, check-in RPC'si ve aşağıdaki üçlü ARDIŞIK
  // çalışıyordu: dashboard açılışı dört ayrı gidiş-dönüş bekliyordu.
  // Yalnız öğrenci listesi RPC'ye bağımlı (aşağıya bakınız); geri kalanın
  // sırayla beklemesi için hiçbir sebep yoktu.
  const [bookCountRes, homeworkCountRes, checkInRes, memberCountRes] =
    await Promise.all([
      // Kurulum adımları için: havuzda kaynak var mı? HEAD sayımı, satır
      // gövdesi taşınmaz.
      supabase
        .from('books')
        .select('id', { count: 'exact', head: true })
        .eq('workspace_id', workspaceId)
        .eq('status', 'active'),
      // Kurulum adımları için: hiç ödev verilmiş mi? Aynı HEAD sayımı
      // kalıbı; tek sorulan "sıfır mı, değil mi".
      supabase
        .from('homework_batches')
        .select('id', { count: 'exact', head: true })
        .eq('workspace_id', workspaceId),
      // Durum bildirimleri tembel materyalize edilir (cron yok): planı olup
      // açık bildirimi olmayan öğrenciler için sıradaki kaydı açar.
      // Idempotent.
      //
      // BU DALGANIN İÇİNDE ama sonucu okunmuyor: yazdığı satırları
      // AŞAĞIDAKİ öğrenci listesi okuyor, o yüzden ondan önce bitmeli.
      // (student/page.tsx'te aynı kalıp kullanılıyor.)
      supabase.rpc('ensure_student_check_ins', { p_workspace_id: workspaceId }),
      // Kurulum adımları için: öğrenciye ya da veliye giriş verilmiş mi?
      // (kullanıcı adı + PIN ya da e-postayla katılmış aktif üye)
      supabase
        .from('workspace_members')
        .select('profile_id', { count: 'exact', head: true })
        .eq('workspace_id', workspaceId)
        .in('role', ['student', 'parent'])
        .eq('status', 'active'),
    ])

  // Kurulum kartının iki girdisi. Sayım düşerse 0 DEĞİL "bilinmiyor":
  // aksi hâlde kart, kitap eklemiş bir öğretmene "kitap ekleyin" derdi.
  const bookCount = countResult(bookCountRes, 'teacher.book_count')
  const homeworkCount = countResult(homeworkCountRes, 'teacher.homework_count')
  const memberCount = countResult(memberCountRes, 'teacher.member_count')

  // RPC'nin sonucu okunmuyor ama arızası GÖRÜNMELİ: bildirim satırları
  // açılmazsa "Durum Bildirimi Bekleyen" sayısı sessizce bayat kalır.
  // Kullanıcıya ayrıca bir şey söylenmiyor (sayı yine gerçek satırlardan
  // geliyor, yanlış değil yalnız eski olabilir); raporlanıyor.
  singleResult(checkInRes, 'teacher.ensure_check_ins')
  // LİSANS DURUMU BAĞLAMDAN GELİYOR, AYRI SORGUDAN DEĞİL.
  //
  // Burada `workspace_licenses` tablosuna ayrı bir sorgu vardı; oysa
  // `getTeacherContext` zaten `get_workspace_usage` RPC'sini çağırıyor
  // ve dönüşünde `license_status` var (058). Aynı bilgi aynı istekte
  // iki kez soruluyordu.
  //
  // KAZANÇ ÖLÇÜLDÜ VE BULUNAMADI — BU YÜZDEN GEREKÇE PERFORMANS DEĞİL.
  //
  // Sorgu silindikten sonra aynı sayfa ölçüldü ve tarama sayıları
  // DÜŞMEDİ, hatta oynadı (profiles 177->193, workspaces 194->204).
  // Yani sayfa yüklemeleri arasındaki doğal dalgalanma, tek bir sorgunun
  // etkisinden büyük. Bu yöntem bu mertebedeki farkları ayırt edemiyor.
  //
  // Değişiklik yine de doğru: aynı bilgi aynı istekte iki kez
  // soruluyordu. Ama bir performans iyileştirmesi olarak sunulamaz.
  const hasLicense = usage?.licenseStatus === 'active'

  const now = new Date()
  const [studentsRes, upcomingRes, dayNotesRes, staleRes, workloads, approvals, trails] = await Promise.all([
    supabase
      .from('teacher_student_operation_view')
      .select('*')
      .eq('workspace_id', workspaceId),
    // BUGÜNKÜ TEMASLAR (§3 kart 4). Öğrenci başına "sıradaki" temastan
    // türetilemez: bir öğrencinin aynı gün iki görüşmesi olabilir ve
    // yalnız biri "sıradaki"dir. Pencere geniş tutulup gün YEREL
    // takvimle aşağıda eleniyor — sabit bir +03:00 varsaymamak için.
    supabase
      .from('service_sessions')
      .select('id, planned_at, current_planned_at, status, student_id, student_services(kind), students!inner(status, full_name)')
      .eq('workspace_id', workspaceId)
      // M1.0-01 §1.1: arşivli öğrencinin oturumları yaklaşan temaslarda görünmez.
      .eq('students.status', 'active')
      // M1.0-02 (140): 'ertelendi' yok; taşınan oturum güncel planıyla
      // 'planlandi' kalır.
      .eq('status', 'planlandi')
      .gte('current_planned_at', new Date(Date.now() - 2 * 86_400_000).toISOString())
      .lte('current_planned_at', new Date(Date.now() + 2 * 86_400_000).toISOString()),
    // ÖĞRENCİ GÜNCELLEMELERİ (R8 §17A) — öğrencilerin yazdığı gün
    // notları. Pencere son 14 gün: akış bir arşiv değil, öğretmenin
    // şu anki bağlamı.
    supabase
      .from('student_day_notes')
      .select('id, student_id, note_date, note_text, updated_at, seen_at')
      .eq('workspace_id', workspaceId)
      .gte('note_date', localDateString(new Date(Date.now() - 14 * 86_400_000)))
      .order('updated_at', { ascending: false })
      .limit(30),
    // ESKİ GECİKMELER (179): 30 günden eski bekleyen kalemler durum
    // hesabına katılmıyor; burada ayrıca sayılır.
    supabase.from('student_overdue_homework_view').select('stale_overdue_items').eq('workspace_id', workspaceId),
    // VERİLEN İŞ: durum, geciken sayıya değil verilen işe oranla bakar.
    loadStudentWorkloads(supabase, workspaceId, now),
    // Onaylar düşerse bölüm "alınamadı" der, sayfanın kalanı açılır.
    loadPendingApprovals(supabase, workspaceId).catch(() => null),
    loadWeekTrails(supabase, workspaceId, now),
  ])

  // PRD · B01 — hata ve boşluk ayrı. Bu sayfada ÖĞRENCİ LİSTESİ her şeyin
  // kaynağı: kartlar, tablo, takip listesi, güncellemelerdeki isimler ve
  // kurulum kartı. Eskiden sorgu düştüğünde `students ?? []` boş diziye
  // dönüyor ve ekranın tamamı "hiç öğrenciniz yok" diyordu: kartlar 0,
  // tablo boş, kurulum kartı "ilk öğrencinizi ekleyin".
  const students = listResult(studentsRes, 'teacher.operation_view')
  const upcoming = listResult(upcomingRes, 'teacher.upcoming_sessions')
  const dayNotes = listResult(dayNotesRes, 'teacher.day_notes')

  const today = todayDateString(now)

  // Bugünün dersleri: sorgu düştüyse `null`, "bugün yok" DEĞİL.
  const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)
  const todayList: TodaySession[] | null = upcoming.ok
    ? upcoming.data
        .map((s) => ({
          id: s.id as string,
          at: (s.current_planned_at ?? s.planned_at) as string | null,
          kind: one(s.student_services)?.kind === 'kocluk' ? 'Koçluk' : 'Ders',
          studentId: s.student_id as string,
          studentName: one(s.students)?.full_name ?? 'İsimsiz öğrenci',
        }))
        .filter((s) => s.at !== null && localDateString(new Date(s.at)) === today)
        .sort((a, b) => a.at!.localeCompare(b.at!))
        .map(({ at, ...s }) => ({ ...s, time: formatSessionClock(new Date(at!)) }))
    : null

  // Aşağıdaki hesaplar boş diziyle de çalışsın diye `[]`; ama ekrana
  // hiçbiri `students.ok` kontrol edilmeden çizilmiyor.
  const raw = (students.ok ? students.data : []) as StudentRow[]

  // Durum motoru satır satır burada çalışır (lib/student-status.ts).
  // View yalnız GİRDİLERİ döndürüyor; eşikler SQL'e gömülmedi ki
  // ayarlanabilir kalsınlar (§7 notu).
  const rows = raw.map((s) => {
    const work = workloadOf(workloads, s.student_id)
    return { ...s, computed: statusFromOperationRow(s, work, now), silentDays: silentDaysFromRow(s, work) }
  })

  const staleOverdue = ((staleRes.data ?? []) as { stale_overdue_items: number | null }[]).reduce(
    (n, r) => n + Number(r.stale_overdue_items ?? 0),
    0
  )

  const firstName = profile.full_name.split(' ')[0]

  // SATIRLAR SUNUCUDA HAZIRLANIR (§5'in kolon sırasıyla: Öğrenci |
  // Teslim | Onay | Bildirim / Not | Sonraki Temas | Durum).
  //
  // Tablo artık istemci bileşeni (arama ve filtre için) ama eşikler,
  // saat farkları ve bildirim sinyali BURADA hesaplanıyor. İstemciye
  // ham zaman damgası geçilseydi, saati kaymış bir kullanıcıda "Bugün"
  // etiketi başka bir güne düşerdi.
  const tableRows: DashboardRow[] = rows.map((s) => {
    const notice = noticeSignal({
      checkInOverdueHours: s.status_update_due_at
        ? Math.max(
            0,
            (now.getTime() - new Date(s.status_update_due_at).getTime()) / 3_600_000
          )
        : 0,
      hasImportantNote: s.has_important_note === true,
      hasCheckedIn: s.last_check_in_at !== null,
    })

    const contactAt = s.next_contact_at ? new Date(s.next_contact_at) : null

    return {
      id: s.student_id,
      name: s.student_full_name ?? 'İsimsiz öğrenci',
      meta: [s.grade_level, s.exam_type].filter(Boolean).join(' · ') || null,

      weeklyTotal: Number(s.weekly_total ?? 0),
      weeklySubmitted: Number(s.weekly_submitted ?? 0),
      weeklyPercent: Number(s.weekly_submitted_percent ?? 0),

      trail: trails?.get(s.student_id) ?? null,

      noticeLabel: notice.label,
      noticeKind: notice.kind,

      contactLabel: contactAt ? formatContactMoment(contactAt, now) : null,
      contactKindLabel: contactAt
        ? s.next_contact_kind === 'kocluk'
          ? 'Koçluk'
          : 'Ders'
        : null,
      contactIsToday: contactAt !== null && localDateString(contactAt) === today,

      silent: s.silentDays !== null && s.silentDays >= STATUS_THRESHOLDS.silentWorkDays,

      status: s.computed.status,
      // B02 · NEDEN: durum motorunun ürettiği hazır Türkçe gerekçeler.
      // Tabloda yalnız rozet görünüyordu; öğretmen "neden dikkat?"
      // sorusu için öğrenciyi tek tek açıyordu. İkinci bir hesap YOK.
      signals: s.computed.signals,
    }
  })

  // ============================================================
  // ÖĞRENCİ GÜNCELLEMELERİ (§17A)
  //
  // Görülmemişler önce; aynı grup içinde en yeni üstte. Öğretmenin
  // okumadığı bir not listenin dibinde kalmamalı.
  // ============================================================
  const nameById = new Map(rows.map((s) => [s.student_id, s.student_full_name]))

  const updates: StudentUpdate[] = (dayNotes.ok ? dayNotes.data : [])
    // Silinmiş/pasif öğrencinin notu akışta görünmez: tıklanınca açılacak
    // bir öğrenci yok.
    .filter((n) => nameById.has(n.student_id as string))
    .sort((a, b) => {
      const sa = a.seen_at === null ? 0 : 1
      const sb = b.seen_at === null ? 0 : 1
      if (sa !== sb) return sa - sb
      return String(b.updated_at).localeCompare(String(a.updated_at))
    })
    .map((n) => ({
      id: n.id as string,
      studentId: n.student_id as string,
      studentName: nameById.get(n.student_id as string) ?? 'İsimsiz öğrenci',
      when: formatNoteMoment(new Date(n.updated_at as string), now),
      text: n.note_text as string,
      seen: n.seen_at !== null,
    }))

  // ============================================================
  // TAKİP GEREKENLER (§17B)
  //
  // Ölçüt tempo DEĞİL, hareket: uzun süredir gerçek akademik hareket
  // göstermeyen öğrenciler. §18'in ayrımı gereği yüzdesi iyi görünen
  // ama ortada olmayan öğrenci de buraya düşer.
  //
  // Sessizlik durum rozetiyle AYNI hesaptan gelir (silentDaysFromRow):
  // teslimi onay bekleyen öğrenci hareketsiz değildir, sıra öğretmendedir.
  // ============================================================
  const setup = {
    hasTerm: !!activeTerm,
    hasBook: bookCount.ok && bookCount.data > 0,
    hasStudent: rows.length > 0,
    hasMemberLogin: memberCount.ok && memberCount.data > 0,
    hasHomework: homeworkCount.ok && homeworkCount.data > 0,
  }
  // GİRDİLERDEN BİRİ BİLİNMİYORSA kurulum kartı hiç çizilmez (PRD · B01):
  // eksik veriyle, kitabı olan öğretmene "ilk kitabınızı ekleyin" derdi.
  const setupKnown = bookCount.ok && homeworkCount.ok && memberCount.ok && students.ok
  const notice = pickTodayNotice({
    trialDaysLeft: hasLicense ? null : trialDaysLeft(usage?.trialEndsAt ?? null),
    quota: usage ? evaluateQuota(usage).isNearLimit : false,
    setup: setupKnown && Object.values(setup).some((done) => !done),
    staleOverdue: students.ok ? staleOverdue : 0,
  })

  const approvalWork = (approvals ?? []).reduce((n, g) => n + g.count, 0)
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'tr')
  const roster = [...tableRows].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || byName(a, b))

  return (
    <div className="max-w-6xl space-y-8 p-6 md:p-8">
      <PageHeader
        title={`Merhaba, ${firstName}`}
        subtitle={todayFormatter.format(now)}
        action={
          rows.length > 0 ? (
            <GiveHomeworkMenu students={[...tableRows].sort(byName).map(({ id, name }) => ({ id, name }))} />
          ) : (
            <Button size="sm" render={<Link href="/teacher/students/new" />}>
              <Plus />
              Öğrenci ekle
            </Button>
          )
        }
      />

      {/* AYNI ANDA EN ÇOK BİR UYARI (web-ux-plan §7.1); sıra lib/today-notice'te. */}
      {notice === 'trial' && <TrialBanner trialEndsAt={usage?.trialEndsAt ?? null} hasLicense={hasLicense} />}
      {notice === 'quota' && usage && <QuotaNotice usage={usage} />}
      {notice === 'setup' && <OnboardingChecklist state={setup} firstStudentId={rows[0]?.student_id ?? null} />}
      {notice === 'stale' && <StaleOverdueBanner count={staleOverdue} />}

      {/* YANLIŞLIKLA AÇILAN ALANI KAPATMA (134): boş panelde, öğretmen
          ekranını kendi girişi sanan öğrencinin çıkış yolu. */}
      {bookCount.ok && homeworkCount.ok && students.ok &&
        bookCount.data === 0 && homeworkCount.data === 0 && rows.length === 0 && (
          <CloseWorkspaceLink />
        )}

      {/* ŞİFRE KURTARMA (133). E-postası olmayan öğrencinin PIN sıfırlama
          isteği uyarı değil, bekleyen iştir. Talep yoksa hiç yer kaplamaz. */}
      <PinRequestsCard />

      {students.ok && rows.length > 0 && (
        <div className="grid grid-cols-1 items-start gap-x-6 gap-y-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <Section
            title={approvalWork > 0 ? `${approvalWork} çalışma onayınızı bekliyor` : 'Onay bekleyenler'}
            variant="card"
            action={
              approvals && approvals.length > APPROVAL_ROWS ? (
                <Button variant="link" size="sm" render={<Link href="/teacher/tasks?filter=approval" />}>
                  Hepsini gör
                </Button>
              ) : undefined
            }
          >
            {approvals === null ? (
              <div className="p-4">
                <SectionUnavailable title="Teslimler şu an alınamadı" retryHref="/teacher" />
              </div>
            ) : approvals.length > 0 ? (
              <SubmissionList groups={approvals.slice(0, APPROVAL_ROWS)} now={now.getTime()} />
            ) : (
              <p className="px-4 py-6 text-sm text-muted-foreground">Bekleyen teslim yok. Öğrenci çalışma gönderince burada görünür.</p>
            )}
          </Section>

          <Section title="Bugünün dersleri" variant="card">
            <TodaySessions sessions={todayList} />
          </Section>
        </div>
      )}

      <Section
        title="Kim nerede?"
        description={students.ok && rows.length > 0 ? `${rows.length} öğrenci, önce ilgi bekleyenler.` : undefined}
        variant="card"
      >
        {students.ok ? (
          <StudentsTable rows={roster} today={today} trailsKnown={trails !== null} />
        ) : (
          <div className="p-4">
            <SectionUnavailable
              title="Öğrenci listesi şu an alınamadı"
              description="Durumlar ve sayılar gösterilemiyor. Bu, öğrenci olmadığı anlamına gelmez."
              retryHref="/teacher"
            />
          </div>
        )}
      </Section>

      {/* Not yoksa bölüm çizilmez; sorgu düştüyse sessizce kaybolmaz. */}
      {(!dayNotes.ok || updates.length > 0) && (
        <Section
          title="Öğrenci güncellemeleri"
          description={
            updates.some((u) => !u.seen)
              ? `Öğrencilerin kendi yazdığı gün notları, ${updates.filter((u) => !u.seen).length} yeni.`
              : 'Öğrencilerin kendi yazdığı gün notları.'
          }
          variant="card"
        >
          {dayNotes.ok && students.ok ? (
            <StudentUpdates updates={updates} />
          ) : (
            <div className="p-4">
              <SectionUnavailable retryHref="/teacher" />
            </div>
          )}
        </Section>
      )}
    </div>
  )
}
