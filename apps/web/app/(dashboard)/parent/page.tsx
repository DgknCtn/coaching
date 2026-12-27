import type { Metadata } from 'next'
import Link from 'next/link'
import { BookOpen, ChevronDown, CircleCheck, MessageCircle, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { WeekTrail } from '@/components/shared/week-trail'
import { loadParentWeek } from '@iz/shared/loaders/parent-week'
import { parentWeekLines } from '@iz/shared/parent-week'
import { parentNotebookLines } from '@iz/shared/parent-notebook'
import { listParentNotes } from '@iz/shared/services/parent-notes'
import { loadTeacherContact } from '@iz/shared/services/teacher-contact'
import { getParentContext } from '@/lib/workspace'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/shared/empty-state'
import { Section } from '@/components/shared/section'
import { HomeworkBatchRow } from '@/components/shared/homework-batch-row'
import { buildHomeworkDetail, type HomeworkDetailItem } from '@/lib/homework-detail'
import { ParentTempoRow } from '@/components/shared/parent-tempo-row'
import { monthPaymentLabel, type MonthPaymentState } from '@/lib/finance'
import { allOk } from '@/lib/data-result'
import { parentStatusBanner } from '@/lib/parent-status'
import { SectionUnavailable } from '@/components/shared/section-unavailable'
import { loadMockExams } from '@iz/shared/loaders/mock-exams'
import { ParentMockSummary } from './mock-summary'
import type { SupabaseClient } from '@supabase/supabase-js'
import { attachExamCurriculum, loadStudentExams } from '@iz/shared/loaders/student-exams'
import { loadExamCurriculumTable } from '@iz/shared/loaders/exam-curriculum-table'
import { loadCurriculumCatalog } from '@/lib/curriculum-catalog'
import { ParentSchoolExams } from './school-exams'
import { PaymentNoticeButton } from './payment-notice-button'
import { loadParentStudent } from '@iz/shared/loaders/parent-overview'
import { summarizeBatch, workSentence } from '@iz/shared/work-summary'

export const metadata: Metadata = { title: 'Veli paneli' }

export const dynamic = 'force-dynamic'

// Velinin ekranı okumasını sağlayan kurallar. Diğer üç ekranla aynı kalıp.
/** Supabase iç içe select'i tek kayıt için de dizi tipinde çözebiliyor. */
type Nested<T> = T | T[] | null
function one<T>(value: Nested<T>): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value
}

/** İçinde bulunulan ayın ilk günü, YEREL takvime göre. */
function currentMonthStartLocal(): string {
  // UTC'den okunsaydı ayın ilk gecesi bir önceki ay açılırdı.
  const ym = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date())
  return `${ym}-01`
}

function currentMonthLabel(): string {
  return new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' }).format(new Date())
}

/** "Pazartesi 16:00, 28 Aralık" */
function formatNextLesson(iso: string): string {
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', ...o }).format(new Date(iso))
  return `${f({ weekday: 'long' })} ${f({ hour: '2-digit', minute: '2-digit' })}, ${f({ day: 'numeric', month: 'long' })}`
}

/** "19 Eyl 10:00" — velinin ekranında tarih ve saat birlikte (§8). */
function formatSessionMoment(iso: string): string {
  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
}

const SESSION_STATUS_LABEL: Record<string, string> = {
  planlandi: 'Planlandı',
  yapildi: 'Yapıldı',
  iptal: 'İptal edildi',
  yapilmadi: 'Yapılmadı',
}

export default async function ParentPage({
  searchParams,
}: {
  /** Seçili öğrenci URL'de tutulur: paylaşılabilir ve geri tuşuyla gezilebilir. */
  searchParams: Promise<{ student?: string }>
}) {
  const { student: requestedStudentId } = await searchParams
  const currentMonthStart = currentMonthStartLocal()
  const { supabase, workspaceId, linkedStudents } = await getParentContext()


  // ÖNCEDEN: bağlı tüm öğrenciler tek sayfada alt alta diziliyordu. Üç
  // çocuklu bir velide sayfa taranamaz hâle geliyordu ve her çocuk için
  // üç sorgu birden çalışıyordu. Artık tek çocuğun detayı gösterilir;
  // geçiş sekmelerle yapılır ve tek çocukta sekme hiç görünmez.
  const activeStudentId =
    requestedStudentId && linkedStudents.some(l => l.students.id === requestedStudentId)
      ? requestedStudentId
      : (linkedStudents[0]?.students.id ?? null)

  const activeLinks = linkedStudents.filter(l => l.students.id === activeStudentId)

  // OKUL SINAVLARI (191): sonucu girilmiş sınavlar ve — resmî müfredata
  // bağlıysa — öğretmenin gördüğü sonuç tablosu. Okunamazsa (191 yok,
  // tablo yok) bölüm çizilmez; sayfanın geri kalanı etkilenmez.
  const db = supabase as unknown as SupabaseClient
  const catalog = await loadCurriculumCatalog(db)
  const allThemes = catalog.courses.flatMap(c => c.themes)
  const loadSchoolExams = async (studentId: string) => {
    try {
      const raw = (await loadStudentExams(db, workspaceId, studentId)).filter(e => e.score !== null)
      if (raw.length === 0) return []
      const linked = await attachExamCurriculum(db, raw)
      return await Promise.all(
        linked.exams.map(async exam => ({
          exam,
          table:
            catalog.available && exam.themeIds?.length
              ? await loadExamCurriculumTable(db, workspaceId, studentId, exam, allThemes).catch(() => null)
              : null,
          courseName: catalog.courses.find(c => c.themes.some(t => exam.themeIds?.includes(t.id)))?.name,
        }))
      )
    } catch {
      return []
    }
  }

  // Bölüm verileri mobil ile ortak yükleyiciden (@iz/shared/loaders/parent-overview).
  const studentData = await Promise.all(
    activeLinks.map(async link => ({
      student: link.students,
      ...(await loadParentStudent(supabase, { workspaceId, studentId: link.students.id, monthStart: currentMonthStart })),
      // Deneme özeti (181): okunamazsa bölüm çizilmez, sayfa etkilenmez.
      mock: await loadMockExams(supabase, link.students.id).catch(() => ({ available: false as const, exams: [] as [] })),
      schoolExams: await loadSchoolExams(link.students.id),
      week: await loadParentWeek(db, { workspaceId, studentId: link.students.id }).catch(() => null),
      notes: await listParentNotes(db, link.students.id, 3).catch(() => []),
      teacher: await loadTeacherContact(db, link.students.id).catch(() => null),
    }))
  )

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-6 md:p-8">
      {studentData.length === 0 && (
        <Section variant="card">
          <EmptyState
            icon={Users}
            mascot="wave"
            title="Bağlı öğrenci yok"
            description="Öğretmeninizden davet bekleniyor."
          />
        </Section>
      )}

      {studentData.map(
        ({
          student,
          bookProgress,
          batches,
          weekly,
          sessions,
          serviceLabelByServiceId,
          batchSummary,
          monthCounts,
          hasOpenNotice,
          paymentState,
          notebook,
          mock,
          schoolExams,
          week,
          notes,
          teacher,
        }) => {
        // Veli dili "Ödendi", öğretmen dili "Tahsil edildi" (§8).
        const paymentLabel = monthPaymentLabel(paymentState as MonthPaymentState, 'parent')

        // "Tekrar dene" aynı öğrencinin sayfasına döner; sekme seçimi
        // kaybolmaz (PRD · B08: "çocuk seçimi korunur").
        const retryHref = `/parent?student=${student.id}`

        const books = bookProgress.ok ? bookProgress.data : []
        // ÖNCE VERİLEN ÖDEV (V5): kitabın bütününe göre yüzde, yeni atanan
        // her kitabı kötü haber gibi gösteriyordu.
        const given = batchSummary ? { total: batchSummary.total, open: batchSummary.open } : null
        const lines = week ? parentWeekLines(student.full_name, week) : null
        const hasDetails = Boolean(notebook) || books.length > 0 || !bookProgress.ok || !batches.ok || batches.data.length > 0
        const latest = batches.ok ? batches.data[0] : undefined

        // Üst bandın kararı saf fonksiyonda (`lib/parent-status.ts`):
        // eskiden burada gömülüydü ve test edilemiyordu — yanlış olumlu
        // özet kusuru da tam o iki satırdaydı.
        const banner = parentStatusBanner(
          batchSummary,
          bookProgress.ok ? bookProgress.data.length : null
        )

        return (
          <div key={student.id} className="space-y-6">
            {/* 1. TEK CÜMLE. Cümle, iz ve karşılaştırma mobil özetle aynı
                kaynaktan (parent-week.ts). Gecikme saklanmaz, hemen altında. */}
            <section className="rounded-[20px] border bg-card p-5 md:p-6">
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                {student.full_name}
                {student.exam_type && <Badge variant="neutral">{student.exam_type}</Badge>}
                {student.grade_level && <Badge variant="neutral">{student.grade_level}</Badge>}
              </p>
              <h1 className="mt-2 font-heading text-2xl font-semibold tracking-tight text-balance">
                {lines?.line ?? 'Haftanın özeti şu an alınamadı.'}
              </h1>
              {week?.trail ? (
                <WeekTrail days={week.trail} today={week.today} className="mt-5" />
              ) : (
                latest && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    {[`Son ödev: ${latest.title}`, workSentence(summarizeBatch(latest))].filter(Boolean).join(' · ')}
                  </p>
                )
              )}
              {lines?.compare && <p className="mt-3 text-sm text-muted-foreground">{lines.compare}</p>}

              {banner.kind === 'overdue' && (
                <div className="mt-4 border-l-4 border-warning pl-3 text-sm">
                  <p className="font-medium">{banner.title}</p>
                  {banner.more.map((line) => (
                    <p key={line} className="text-muted-foreground">
                      {line}
                    </p>
                  ))}
                </div>
              )}
              {/* DAR VE DOĞRU İFADE (PRD · B08): ekranın bildiği yalnız
                  gecikme olmadığı; "her şey yolunda" demez. */}
              {banner.kind === 'noOverdue' && (
                <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
                  <CircleCheck className="size-4 shrink-0 text-success" aria-hidden />
                  Gecikmiş çalışma görünmüyor.
                </p>
              )}
            </section>

            {/* Ödev durumu alınamadıysa NE uyarı NE olumlu özet: ikisi
                de bilinmeyen bir sayıya dayanırdı. */}
            {banner.kind === 'unknown' && (
              <SectionUnavailable
                title="Ödev durumu şu an alınamadı"
                description="Gecikmiş çalışma olup olmadığı şu an gösterilemiyor. Bu, gecikme olmadığı anlamına gelmez."
                retryHref={retryHref}
              />
            )}

            {notes.length > 0 && (
              <Section title="Öğretmeninden" variant="card">
                <ul className="divide-y">
                  {notes.map((n) => (
                    <li key={n.id} className="px-4 py-3">
                      <p className="whitespace-pre-line text-sm">{n.note_text}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{formatSessionMoment(n.created_at)}</p>
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {week?.nextSessionAt && (
              <p className="flex flex-wrap items-baseline justify-between gap-2 rounded-[20px] border bg-card px-5 py-4 text-sm">
                <span className="text-muted-foreground">Sıradaki ders</span>
                <span className="font-medium">{formatNextLesson(week.nextSessionAt)}</span>
              </p>
            )}

            {/* BU AYIN DERSLERİ (§8).

                Veli "kaç hizmet planlandı, kaçı yapıldı"yı TARİH/SAAT
                ile görüyor. Sayılar öğretmenin ekranıyla aynı view'dan
                geliyor (082 ay atfı dahil); ayrı hesaplansaydı iki
                taraf aynı ay için farklı sayı görürdü.

                ÖDEME DURUMU VAR, TUTAR YOK: finans tabloları veliye
                kapalı (066). Ekran yalnız "Ödendi / Kısmi / Bekliyor"
                diyor; rakamı öğretmen söyler.

                SORGU DÜŞTÜYSE BÖLÜM GİZLENMİYOR: eskiden `plannedCount`
                0'a düşüyor ve bölüm hiç çizilmiyordu — veli "bu ay ders
                yok" diye okurdu. */}
            {monthCounts === null && (
              <Section title={`${currentMonthLabel()} dersleri`}>
                <SectionUnavailable retryHref={retryHref} />
              </Section>
            )}

            {monthCounts !== null && sessions.ok && monthCounts.planned > 0 && (
              <Section
                title={`${currentMonthLabel()} dersleri`}
                description={`${monthCounts.done} / ${monthCounts.planned} ders yapıldı.`}
                variant="card"
                contentClassName="p-4"
              >
                {paymentLabel && (
                  <div className="mb-3 flex flex-wrap items-center gap-3">
                    <Badge variant={paymentState === 'paid' ? 'success' : 'warning'}>
                      {paymentLabel}
                    </Badge>
                    <PaymentNoticeButton
                      studentId={student.id}
                      monthStart={currentMonthStart}
                      monthLabel={currentMonthLabel()}
                      pending={hasOpenNotice}
                    />
                  </div>
                )}

                <ul className="divide-y text-sm">
                  {sessions.data.map((session) => {
                    const planned = session.planned_at as string
                    // M1.0-02 (140): güncel plan ayrı kolonda; gerçekleşme
                    // anı yalnız yapılmış oturumda dolu.
                    const actual = ((session.actual_at ?? session.current_planned_at) as string | null) ?? null
                    // "19 Eyl 10:00 → 20 Eyl 11:00" (§7-A no.3): ilk
                    // planlanan tarih SİLİNMEZ, nihai durum yanında
                    // gösterilir. Veli neyin değiştiğini görebilmeli.
                    const moved = actual && new Date(actual).getTime() !== new Date(planned).getTime()
                    // M1.0-05: "5 Ekim · Online Birebir Ders · ..." — tutar
                    // hâlâ yok (066), yalnız hangi hizmetin oturumu olduğu
                    // ekleniyor. Etiket bulunamazsa (silinmiş/pasif hizmet)
                    // sessizce atlanır, uydurma bir ad gösterilmez.
                    const serviceLabel =
                      serviceLabelByServiceId[session.service_id as string] ?? null
                    return (
                      <li
                        key={session.id as string}
                        className="flex flex-wrap items-baseline justify-between gap-2 py-2"
                      >
                        <span className="tabular-nums">
                          {moved ? (
                            <>
                              <span className="text-muted-foreground line-through">
                                {formatSessionMoment(planned)}
                              </span>{' '}
                              → {formatSessionMoment(actual)}
                            </>
                          ) : (
                            formatSessionMoment(planned)
                          )}
                          {serviceLabel && (
                            <span className="text-muted-foreground"> · {serviceLabel}</span>
                          )}
                          {session.duration_minutes != null && (
                            <span className="text-muted-foreground">
                              {' '}
                              · {session.duration_minutes} dk
                            </span>
                          )}
                        </span>
                        <Badge
                          variant={
                            session.status === 'yapildi'
                              ? 'success'
                              : session.status === 'planlandi'
                                ? 'neutral'
                                : 'warning'
                          }
                        >
                          {SESSION_STATUS_LABEL[session.status as string] ??
                            (session.status as string)}
                        </Badge>
                      </li>
                    )
                  })}
                </ul>
              </Section>
            )}

            {mock.available && mock.exams.length > 0 && (
              <Section title="Son deneme">
                <ParentMockSummary exams={mock.exams} />
              </Section>
            )}

            {schoolExams.length > 0 && (
              <Section title="Okul sınavları">
                <ParentSchoolExams exams={schoolExams} />
              </Section>
            )}

            {/* 5. AYRINTILAR: ödevler, kitaplar, soru çözümü. İlk bakışta
                gerekmeyen her şey burada; kitap başına TEK satır (V4). */}
            {hasDetails && (
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-[20px] border bg-card px-5 py-4 font-medium [&::-webkit-details-marker]:hidden">
                Ayrıntılar: ödevler, kitaplar, soru çözümü
                <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <div className="mt-6 space-y-6">
            {!batches.ok && (
              <Section title="Son ödevler">
                <SectionUnavailable retryHref={retryHref} />
              </Section>
            )}

            {batches.ok && batches.data.length > 0 && (
              <Section title="Son ödevler" variant="card">
                <ul className="divide-y">
                  {batches.data.slice(0, 5).map((batch) => {
                    const items = batch.homework_items as unknown as {
                      id: string
                      status: string
                      rejected_at: string | null
                      book_id: string | null
                      section_id: string | null
                      books: Nested<{ title: string; tracking_mode: string }>
                      book_sections: Nested<{ title: string }>
                      book_tests: Nested<{ order_index: number }>
                    }[]
                    const detail = buildHomeworkDetail(
                      items.map<HomeworkDetailItem>((i) => ({
                        bookId: i.book_id,
                        bookTitle: one(i.books)?.title ?? null,
                        trackingMode: one(i.books)?.tracking_mode ?? null,
                        sectionId: i.section_id,
                        sectionTitle: one(i.book_sections)?.title ?? null,
                        orderIndex: one(i.book_tests)?.order_index ?? null,
                      }))
                    )

                    return (
                      <li key={batch.id}>
                        <HomeworkBatchRow
                          title={batch.title}
                          dueDate={batch.due_date}
                          // Üstteki uyarıyla aynı kural: gönderilen iş
                          // gecikmiş sayılmaz (web-ux-plan §2.0).
                          summary={summarizeBatch(batch)}
                          detail={detail}
                          note={batch.description}
                          dateStyle={{ day: 'numeric', month: 'long' }}
                        />
                      </li>
                    )
                  })}
                </ul>
              </Section>
            )}

            {!bookProgress.ok && (
              <Section title="Kitap ilerlemesi">
                <SectionUnavailable retryHref={retryHref} />
              </Section>
            )}

            {books.length > 0 && (
              <Section
                title="Kitaplar"
                description={given && given.total > 0 ? `Bugüne kadar verilen ${given.total} ödevin ${given.total - given.open} tanesi bitti.` : undefined}
                variant="card"
              >
                <ul className="divide-y">
                  {books.map((p) => (
                    <li key={p.student_book_assignment_id}>
                      <Link href={`/parent/students/${student.id}/books/${p.book_id}`} className="block px-4 py-3 hover:bg-accent">
                        <ParentTempoRow
                          bookTitle={p.book_title}
                          startDate={p.start_date}
                          targetEndDate={p.target_end_date}
                          totalUnits={Number(p.total_tests ?? 0)}
                          completedUnits={Number(p.completed_tests ?? 0)}
                          previouslyCompleted={Number(p.previous_tests ?? 0)}
                          trackingMode={p.tracking_mode}
                          bare
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {notebook && (
              <Section title="Soru çözümü" variant="card" contentClassName="space-y-1 p-4 text-sm">
                {parentNotebookLines(notebook).map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </Section>
            )}
              </div>
            </details>
            )}

            {/* 6. KİME YAZACAĞIM? Numara yalnız öğretmen ayarlardan açtıysa (K-W6). */}
            {teacher && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border bg-card px-5 py-4">
                <p className="text-sm">
                  <span className="text-muted-foreground">Öğretmeni</span> <span className="font-medium">{teacher.name}</span>
                </p>
                {teacher.whatsapp && (
                  <Button variant="outline" render={<a href={teacher.whatsapp} target="_blank" rel="noreferrer" />}>
                    <MessageCircle />
                    WhatsApp&apos;tan yaz
                  </Button>
                )}
              </div>
            )}

            {/* "HENÜZ VERİ YOK" YALNIZ ÜÇ SORGU DA BAŞARILIYSA.
                Eskiden bu mesaj hata durumunda da çıkıyordu ve açıklaması
                "Öğretmen henüz kitap veya ödev atamamış" idi: bir arıza,
                öğretmeni yanlışlıkla suçlayan bir cümleye dönüşüyordu. */}
            {allOk(bookProgress, batches, weekly) &&
              books.length === 0 &&
              batches.ok &&
              batches.data.length === 0 &&
              weekly.ok &&
              !weekly.data && (
              <Section variant="card">
                <EmptyState
                  icon={BookOpen}
                  title="Henüz veri yok"
                  description="Öğretmen henüz kitap veya ödev atamamış."
                />
              </Section>
            )}
          </div>
        )
      })}
    </div>
  )
}
