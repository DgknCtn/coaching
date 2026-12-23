import type { Metadata } from 'next'
import { Waypoints } from 'lucide-react'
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

  // Hesapların hiçbiri burada değil: görünüm mobil ile ortak yükleyiciden
  // (@iz/shared/loaders/haftam). Sorgu hatası fırlatılır ve sayfa hata
  // sınırına (student/error.tsx) düşer (B01).
  const [view, homework, focus, progress] = await Promise.all([
    loadHaftamView(supabase, { studentId: student.id, workspaceId }),
    loadStudentBatches(supabase, { studentId: student.id, workspaceId }),
    // Odak süresi (183): tablo yoksa ya da okunamazsa zamanlayıcı gizlenir.
    loadFocusSummary(supabase, student.id, new Date(Date.now() - 7 * 86_400_000)),
    // Seri süs bilgisidir: okunamazsa sayfa onsuz açılır.
    loadStudentProgress(supabase, { studentId: student.id, workspaceId }).catch(() => null),
  ])

  // HAFTA AÇILMADAN VERİLEN ÖDEV DE BURADA (web-ux-plan O1): 19 sayfası
  // teslim bekleyen öğrenciye "çalışma haftan yok" denmez.
  const trail = progress && streakText(progress.streak)
  const outside = homeworkOutsideWeek(homework.batches, homework.activeFlowId)
  const outsideSection = outside.length > 0 && (
    <Section title="Haftaya bağlı olmayan ödevler">
      <HomeworkList batches={outside} />
    </Section>
  )

  if (!view) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 p-6 md:p-8">
        <PageHeader
          title="Haftam"
          subtitle="Bu haftanın yükü, son teslimi ve kendi günlük planın."
        />
        {/* HAFTA MANUEL AÇILIR ve bu bilinçli bir tasarım (bu turda
            doğrulandı): görüşmenin takvimde olması yeni çalışma
            haftasının başladığı anlamına gelmiyor. Bu yüzden boş durum
            bir hata değil, normal bir hâl — metin de öyle. */}
        {outsideSection || (
          <div className="rounded-lg border bg-card">
            <EmptyState
              icon={Waypoints}
              mascot="sleep"
              title="Şu an açık bir çalışma haftan yok"
              description="Öğretmenin yeni bir çalışma haftası açtığında bu haftanın yükü ve son teslimi burada görünecek."
            />
          </div>
        )}
      </div>
    )
  }

  return (
    // YEDİ SÜTUN DAR KAPTA OKUNMAZ: bu ekran haftanın tamamını tek
    // bakışta göstermek için var (§5), o yüzden diğer öğrenci
    // ekranlarının max-w-4xl kabını kullanmıyor.
    <div className="mx-auto max-w-[110rem] space-y-6 p-4 md:p-6">
      <PageHeader
        title="Haftam"
        subtitle="Bu haftanın yükü, kendi planın ve resmi son teslimin."
        badges={
          trail ? (
            <span className="rounded-full border border-success-border bg-success-subtle px-2 py-0.5 text-xs font-medium text-success-foreground">{trail}</span>
          ) : undefined
        }
      />
      {focus.available && <FocusTimer weekMinutes={focus.minutes} />}
      <HaftamClient view={view} />
      {outsideSection && <div className="max-w-4xl">{outsideSection}</div>}
    </div>
  )
}
