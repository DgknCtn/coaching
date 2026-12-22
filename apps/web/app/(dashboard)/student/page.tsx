import type { Metadata } from 'next'
import Link from 'next/link'
import { batchStateLabel, counterLabel, todayDateString } from '@/lib/homework-status'
import { unitLabel } from '@/lib/unit-labels'
import { BookOpen, ClipboardList } from 'lucide-react'
import { EmptyState } from '@/components/shared/empty-state'
import { MetricRow } from '@/components/shared/metric-row'
import { getStudentContext } from '@/lib/workspace'
import { HomeworkList } from './homework-list'
import { PastDebtBlock } from './past-debt-block'
import { CheckInCard } from './check-in-card'
import { PageHeader } from '@/components/shared/page-header'
import { Section } from '@/components/shared/section'
import { AlertBanner } from '@/components/shared/alert-banner'
import { ProgressBar } from '@/components/shared/progress-bar'
import { loadMistakeData } from '@/lib/mistakes/load'
import { STUDENT_BATCHES_SELECT, organizeStudentHomework } from '@iz/shared/loaders/student-homework'
import { todayStats } from '@/lib/mistakes/today'
import { formatPercent } from '@/lib/format'
import { TodayCard } from '@/components/mistakes/today-card'

export const metadata: Metadata = { title: 'Ödevlerim' }

export const dynamic = 'force-dynamic'

export default async function StudentPage() {
  const { supabase, student, workspaceId } = await getStudentContext()
  // Hata defteri + soru takibi (161) — ödev sorgularıyla paralel başlar.
  // Tablolar yoksa null: kart hiç çizilmez, ödev ekranı aynen kalır.
  const notebookPromise = loadMistakeData(supabase, { workspaceId, studentId: student.id, days: 7, withPhotos: false })

  // Ödevler, kitap ilerlemesi ve bildirim materyalizasyonu birbirinden
  // bağımsız — tek dalgada çalışırlar.
  const [
    { data: batches },
    { data: bookProgress },
    ,
    { data: weekly },
    { data: activeFlow },
  ] = await Promise.all([
    supabase
      .from('homework_batches')
      .select(STUDENT_BATCHES_SELECT)
      .eq('student_id', student.id)
      .eq('workspace_id', workspaceId)
      .eq('status', 'active')
      .order('due_date', { ascending: true }),
    supabase
      .from('student_book_progress_view')
      .select('*')
      .eq('student_id', student.id)
      .eq('workspace_id', workspaceId),
    // Sonucu okunmuyor ama aşağıdaki sorgudan ÖNCE bitmeli (yazdığı satırı
    // o okuyor) — bu yüzden bu dalganın içinde, sonrakinden önce.
    supabase.rpc('ensure_student_check_ins', { p_workspace_id: workspaceId }),
    // Haftalık özet: veli panelinin kullandığı görünümün aynısı.
    supabase
      .from('student_weekly_homework_summary_view')
      .select('*')
      .eq('student_id', student.id)
      .eq('workspace_id', workspaceId)
      .maybeSingle(),
    // AKTİF HAFTALIK AKIŞ (R7-06.02). Öğrenci kendi akışını okuyabilir
    // (077 · weekly_flows_read_self); yazma yok, haftayı öğretmen kurar.
    // Bu satır ekranın "hangi iş bu haftanın işi" sorusunu yanıtlar.
    supabase
      .from('weekly_flows')
      .select('id, due_at')
      .eq('student_id', student.id)
      .eq('workspace_id', workspaceId)
      .eq('status', 'active')
      .maybeSingle(),
  ])

  // Açık durum bildirimi (varsa) — süresi gelen tek kayıt.
  const { data: openCheckIn } = await supabase
    .from('student_check_ins')
    .select('id, due_at')
    .eq('student_id', student.id)
    .eq('status', 'pending')
    .lte('due_at', new Date().toISOString())
    .order('due_at', { ascending: true })
    .limit(1)
    .maybeSingle()


  // DURUM TARİH FİLTRESİNDEN DEĞİL, TEK KAYNAKTAN (068 · rapor bulgusu 4).
  //
  // Önceden iki liste vardı: "tarihi geçmiş VE içinde pending kalem
  // olanlar" ve "tarihi geçmemiş olanlar". Vadesi geçmiş ama bütün
  // kalemleri onaya gönderilmiş — ya da öğretmenin İADE ETTİĞİ — bir
  // grup ikisine de girmiyordu ve ekrandan tamamen kayboluyordu. Başka
  // ödev yoksa öğrenciye "Tüm ödevler tamamlandı" bile deniyordu.
  //
  // Artık her grup deriveBatchState ile tam olarak BİR kovaya düşüyor.
  const allBatches = batches ?? []

  // ============================================================
  // GÜNCEL HAFTA EN ÜSTTE (R7-06.02)
  // ============================================================
  //
  // ÖNCEDEN: ekran ödevleri YALNIZ duruma göre diziyordu ve "geciken"
  // her zaman en üstteydi. Doğa testinde sonuç şu oldu: öğrenci ekrana
  // girince önce 5 eski gecikmiş ödev gördü, aktif haftanın Mini Test
  // Ödevi aşağıda "Yapılacak" bölümüne gömüldü. Gerçek bir öğrencide
  // geçmiş borç arttıkça güncel haftanın işi tamamen görünmez hale
  // gelir.
  //
  // PEDAGOJİK İLKE (belge): *"Güncel hafta öğrencinin ana çalışma
  // alanıdır; geçmiş borç öğrenciyi yıl boyu 'borçlu' tutmamalı."*
  //
  // Geçmiş borç SİLİNMİYOR, yalnız ikinci plana alınıyor: kapalı bir
  // blokta, tek satırlık özet altında. Ayrım kararı
  // lib/homework-status.ts'te çünkü veli paneli ve rapor da aynı
  // soruyu soracak.
  // Bölümleme ve sayaçlar mobil ile ortak (@iz/shared/loaders/student-homework).
  const { current, past, overdueThisWeek, pastOverdueCount, pastOpenCount, openCount, subtitle } =
    organizeStudentHomework(allBatches, activeFlow?.id ?? null)

  const notebook = await notebookPromise

  return (
    <div className="mx-auto max-w-2xl space-y-8 p-6 md:p-8">
      <PageHeader
        title="Ödevlerim"
        subtitle={subtitle}
      />

      {openCheckIn && <CheckInCard checkInId={openCheckIn.id} />}

      {notebook && <TodayCard stats={todayStats(notebook, todayDateString())} targets={notebook.targets} />}

      {/* Haftalık özet. Bu görünüm bugüne kadar YALNIZ veli panelindeydi;
          öğrenci kendi haftasının toplamını göremiyordu. */}
      {weekly && (
        <MetricRow
          className="grid-cols-2 md:grid-cols-5"
          metrics={[
            { label: 'Bu hafta verilen', value: Number(weekly.assigned_tests ?? 0) },
            { label: counterLabel('completed', 'student'), value: Number(weekly.completed_tests ?? 0) },
            {
              label: counterLabel('pendingApproval', 'student'),
              value: Number(weekly.pending_approval_tests ?? 0),
            },
            // ETİKET KAPSAMINI SÖYLÜYOR (R7-06.11). Bu görünüm TAKVİM
            // HAFTASINI sayıyor; "Geciken 0" derken geçmişten 5 gecikmiş
            // ödev varsa kullanıcı çelişki görüyordu. İkisi de doğruydu,
            // biri neyin sıfırı olduğunu söylemiyordu.
            {
              label: counterLabel('overdueThisWeek', 'student'),
              value: Number(weekly.overdue_tests ?? 0),
            },
            { label: counterLabel('pastDebt', 'student'), value: pastOpenCount },
          ]}
        />
      )}

      {overdueThisWeek > 0 && (
        <AlertBanner
          tone="warning"
          title={`Bu hafta ${overdueThisWeek} gecikmiş ödev`}
          description="Bunları en kısa sürede tamamlamayı unutma."
        />
      )}

      {/* ============================================================
          GÜNCEL HAFTA — EKRANIN İLK ÇALIŞMA ALANI (R7-06.02)
          ============================================================ */}
      {current.sections.length > 0 && (
        <Section title="Bu haftaki işim">
          <div className="space-y-6">
            {current.sections.map(section => (
              <div key={section.state} className="space-y-3">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {batchStateLabel(section.state, 'student')}
                </p>
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                <HomeworkList batches={section.items as any} />
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* Aktif hafta yoksa güncel iş de yoktur: Haftalık Akış manuel
          açılıyor (bilinçli tasarım) ve açılmamışken ödevleri "bu hafta"
          saymak olmayan bir haftayı varmış gibi göstermek olurdu. Bu
          durumda bütün açık ödevler aşağıdaki blokta yaşar. */}
      {past.sections.length > 0 && (
        <PastDebtBlock
          openCount={pastOpenCount}
          overdueCount={pastOverdueCount}
          hasCurrentWeek={current.sections.length > 0}
          sections={past.sections}
        />
      )}

      {/* HİÇ ÖDEV OLMAMASI TAMAMLANMA DEĞİLDİR (rapor bulgusu 4).
          Önceden iki durum aynı başarı şeridini gösteriyordu: henüz
          hiç ödev almamış öğrenciye de "Harika iş çıkardın" deniyordu. */}
      {allBatches.length === 0 ? (
        <div className="rounded-lg border bg-card">
          <EmptyState
            icon={ClipboardList}
            title="Henüz ödevin yok"
            description="Öğretmenin sana ödev verdiğinde burada görünecek."
          />
        </div>
      ) : openCount === 0 ? (
        <AlertBanner
          tone="success"
          title="Bekleyen ödevin yok"
          description="Yapılacak bir şey kalmadı — güzel gidiyor."
        />
      ) : null}

      {/* ÖNCEDEN: hiç kitap atanmamışsa bu blok tamamen gizleniyor ve ekran
          sessizce boş kalıyordu. Boş durum artık açıkça söyleniyor. */}
      {(bookProgress?.length ?? 0) === 0 ? (
        <Section title="Kitap ilerlemem">
          <div className="rounded-lg border bg-card">
            <EmptyState
              icon={BookOpen}
              title="Henüz kitabın yok"
              description="Öğretmenin sana bir kitap atadığında ilerlemen burada görünecek."
            />
          </div>
        </Section>
      ) : (
        <Section title="Kitap ilerlemem">
          <div className="space-y-3">
            {bookProgress!.map(p => (
              <Link
                key={p.student_book_assignment_id}
                href={`/student/books/${p.book_id}`}
                className="block rounded-lg border bg-card p-4 transition-colors hover:border-foreground/20"
              >
                <div className="mb-3 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{p.book_title}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{p.subject}</p>
                  </div>
                  <span className="shrink-0 text-2xl font-semibold tabular-nums tracking-tight">
                    {formatPercent(p.completion_percentage)}
                  </span>
                </div>
                <ProgressBar
                  value={Number(p.completion_percentage)}
                  label={`${p.book_title} ilerlemesi`}
                />
                <p className="mt-2 text-xs text-muted-foreground">
                  {p.completed_tests} / {p.total_tests} {unitLabel(p.tracking_mode)} tamamlandı ·{' '}
                  {p.remaining_tests} kaldı
                </p>
                <p className="mt-1 text-xs text-primary">Kitap haritasını gör →</p>
              </Link>
            ))}
          </div>
        </Section>
      )}
    </div>
  )
}
