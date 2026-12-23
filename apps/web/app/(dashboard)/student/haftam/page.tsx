import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronRight, Waypoints } from 'lucide-react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { knownExamCountdown } from '@iz/shared/exam-dates'
import { countDueMistakes } from '@iz/shared/mistakes/today'
import { todayDateString } from '@/lib/homework-status'
import { CheckInCard } from '../check-in-card'
import { EmptyState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { Section } from '@/components/shared/section'
import { getStudentContext } from '@/lib/workspace'
import { loadHaftamView } from '@iz/shared/loaders/haftam'
import { homeworkOutsideWeek, loadStudentBatches } from '@iz/shared/loaders/student-homework'
import { loadStudentProgress } from '@iz/shared/loaders/student-progress'
import { streakText } from '@iz/shared/streak'
import { loadFocusSummary } from '@iz/shared/focus'
import { HomeworkList } from '../homework-list'
import { FocusTimer } from './focus-timer'
import { HaftamClient } from './haftam-client'

export const metadata: Metadata = { title: 'Haftam' }

export const dynamic = 'force-dynamic'

// HAFTAM — öğrencinin haftalık çalışma alanı (R7-06.03).
//
// ============================================================
// NEDEN BU EKRAN VAR
//
// Öğrenci menüsündeki "Akışım" haftalık akış DEĞİLDİ; akademik/konu
// takvimiydi. Öğretmen tarafında Haftalık Akış ekranı aylardır
// çalışıyordu ama öğrencinin karşılığı boştu: aktif haftayı, resmi son
// teslimi, günlük dağılımı ve kendi planını yönetebileceği bir yer yoktu.
//
// ============================================================
// HESAPLARIN HİÇBİRİ BURADA YAZILMIYOR
//
// Tempo, dağıtım cümlesi, günlük dağılım ve son teslim metni
// lib/weekly-flow.ts'ten geliyor — öğretmen ekranının kullandığı aynı
// fonksiyonlar. İkinci bir hesap yazılsaydı öğrenci kendi ekranında bir
// tempo, öğretmen kendi ekranında başka bir tempo görürdü ve hangisinin
// doğru olduğunu bilmenin yolu olmazdı.
//
// ============================================================
// ÖĞRENCİNİN PLANI RESMİ DEADLINE DEĞİL
//
// Ekran iki zamanı AYRI gösterir: akışın tek resmi kapanışı
// (`weekly_flows.due_at`) ve öğrencinin kendi günlük dağıtımı
// (`homework_items.planned_for_date`). İkincisi bir söz değil bir
// niyettir; hiçbir gecikme hesabına girmez.

export default async function HaftamPage() {
  const { supabase, student, workspaceId } = await getStudentContext()
  const ctx = { studentId: student.id, workspaceId }
  const today = todayDateString()

  // Hesapların hiçbiri burada değil: görünüm mobil ile ortak yükleyiciden
  // (@iz/shared/loaders/haftam). Sorgu hatası fırlatılır ve sayfa hata
  // sınırına (student/error.tsx) düşer (B01).
  const [view, homework, focus, progress, due, checkIn] = await Promise.all([
    loadHaftamView(supabase, ctx),
    loadStudentBatches(supabase, ctx),
    // Odak süresi (183): tablo yoksa ya da okunamazsa zamanlayıcı gizlenir.
    loadFocusSummary(supabase, student.id, new Date(Date.now() - 7 * 86_400_000)),
    // Aşağıdakiler ana işi durdurmaz: okunamazsa sayfa onlarsız açılır.
    loadStudentProgress(supabase, ctx).catch(() => null),
    countDueMistakes(supabase, ctx, today).catch(() => 0),
    openCheckIn(supabase, ctx).catch(() => null),
  ])

  // HAFTA AÇILMADAN VERİLEN ÖDEV DE BURADA (web-ux-plan O1): 19 sayfası
  // teslim bekleyen öğrenciye "çalışma haftan yok" denmez.
  const trail = progress && streakText(progress.streak)
  const outside = homeworkOutsideWeek(homework.batches, homework.activeFlowId)
  const exam = knownExamCountdown(student.exam_type)
  const facts = [
    view && (/^Son teslim/.test(view.dueText) ? view.dueText : `Son teslim: ${view.dueText}`),
    exam && (exam.days === 0 ? `${exam.label} bugün` : `${exam.label} sınavına ${exam.days} gün`),
  ].filter(Boolean)

  return (
    <div className="mx-auto max-w-[110rem] space-y-6 p-4 md:p-8">
      <div className="mx-auto max-w-2xl space-y-4">
        <PageHeader
          title="Haftam"
          subtitle={facts.join(' · ') || undefined}
          badges={
            trail ? (
              <span className="rounded-full border border-success-border bg-success-subtle px-2 py-0.5 text-xs font-medium text-success-foreground">{trail}</span>
            ) : undefined
          }
        />
        {checkIn && <CheckInCard checkInId={checkIn} />}
      </div>

      {view && <HaftamClient view={view} />}

      <div className="mx-auto max-w-2xl space-y-6">
        {outside.length > 0 ? (
          <Section title="Haftaya bağlı olmayan ödevler">
            <HomeworkList batches={outside} />
          </Section>
        ) : (
          // HAFTA MANUEL AÇILIR ve bu bilinçli bir tasarım: boş durum bir
          // hata değil, normal bir hâl. Metin de öyle.
          !view && (
            <div className="rounded-[20px] border bg-card">
              <EmptyState
                icon={Waypoints}
                mascot="sleep"
                title="Şu an açık bir çalışma haftan yok"
                description="Öğretmenin yeni haftayı açınca işlerin burada görünecek."
              />
            </div>
          )
        )}
        <nav aria-label="Diğer çalışmalar" className="divide-y overflow-hidden rounded-[20px] border bg-card">
          {due > 0 && <RowLink href="/student/hata-defteri/tekrar">{due} hatanı tekrar etme zamanı</RowLink>}
          <RowLink href="/student/soru">Bugün çözdüğün soruları gir</RowLink>
        </nav>
        {focus.available && <FocusTimer weekMinutes={focus.minutes} />}
      </div>
    </div>
  )
}

function RowLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="flex min-h-14 items-center justify-between gap-3 px-5 py-3 text-sm font-medium hover:bg-muted/50">
      {children}
      <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
    </Link>
  )
}

/** Öğretmenin istediği durum bildirimi; vakti geldiyse sayfanın başında. */
async function openCheckIn(db: SupabaseClient, { studentId, workspaceId }: { studentId: string; workspaceId: string }): Promise<string | null> {
  await db.rpc('ensure_student_check_ins', { p_workspace_id: workspaceId })
  const { data } = await db
    .from('student_check_ins')
    .select('id')
    .eq('student_id', studentId)
    .eq('status', 'pending')
    .lte('due_at', new Date().toISOString())
    .order('due_at', { ascending: true })
    .limit(1)
    .maybeSingle()
  return data?.id ?? null
}
