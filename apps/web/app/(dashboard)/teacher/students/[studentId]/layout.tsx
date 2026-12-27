import type { Metadata } from 'next'
import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getTeacherContext } from '@/lib/workspace'
import { BRAND } from '@/lib/brand'
import { todayDateString } from '@/lib/homework-status'
import { licenseBadgeProps } from '@/lib/plans'
import { StudentMenu } from './student-menu'
import { StudentTabs } from './student-tabs'
import { StudentHeaderBadges } from './student-header-badges'
import { StudentTagPicker } from './student-tag-picker'
import { loadStudentTags } from '@/lib/student-tags'
import { formatFocusMinutes } from '@iz/shared/focus'
import { loadStudentFocus } from '@/lib/student-focus'
import { loadTeacherProfile } from '@iz/shared/services/teacher-students'
import { GUARDIAN_RELATION_LABEL } from '@iz/shared/validation'

/**
 * ÖĞRENCİ ÇALIŞMA MASASI (067).
 *
 * ============================================================
 * NEDEN VAR
 *
 * Müfredat Akışı, Kaynak Planı, Haftalık Plan, Koruma Havuzu ve Rapor —
 * beş ekran da AYNI öğrencinin üzerinde çalışıyor ama beş ayrı sayfa
 * gibi davranıyordu: her birine sol menüden girilip her seferinde
 * öğrenci seçiliyordu. Oysa bir Zoom görüşmesinde öğretmen bu beşi arka
 * arkaya dolaşıyor.
 *
 * Bu layout, beşini tek bir ekranın sekmeleri hâline getirir. Rotalar
 * DEĞİŞMEDİ: her sekme hâlâ gerçek bir adres (paylaşılabilir, yer
 * imlenebilir, geri tuşuyla gezilebilir) ve verisini kendi server
 * component'inde çekiyor. Değişen tek şey, öğrenci başlığının ve sekme
 * şeridinin gezinme sırasında YERİNDE KALMASI.
 *
 * NEDEN CLIENT STATE'Lİ BİR SEKME BİLEŞENİ DEĞİL: sekmeler sunucuda veri
 * çekimini belirliyor. İçeriği client state'te tutmak, beş ekranın
 * verisini de peşinen yüklemek ya da adres çubuğunu ekrandan koparmak
 * demekti.
 * ============================================================
 *
 * EK SORGU YOK: getTeacherContext React.cache ile sarılı, üstteki
 * teacher layout'u ve alttaki sayfa zaten aynı istekte çağırıyor.
 */
// BAŞLIK: "Sınavlar · Doğa · İZ" (İnceleme raporu F4). Çoklu sekmede ve
// tarayıcı geçmişinde hangi öğrencinin hangi ekranı olduğu okunur. Kök
// şablon (%s · İZ) iç içe zincirlenmediği için marka burada da yazılı.
export async function generateMetadata({ params }: { params: Promise<{ studentId: string }> }): Promise<Metadata> {
  const { studentId } = await params
  const { supabase, workspaceId } = await getTeacherContext()
  const { data } = await supabase.from('students').select('full_name').eq('id', studentId).eq('workspace_id', workspaceId).maybeSingle()
  const name = (data?.full_name as string | undefined) ?? 'Öğrenci'
  return { title: { template: `%s · ${name} · ${BRAND.name}`, default: name } }
}

export default async function StudentWorkbenchLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ studentId: string }>
}) {
  const { studentId } = await params
  const { supabase, workspaceId, usage } = await getTeacherContext()

  // EN YAKIN OKUL SINAVI (İz Revize 3.0 · Ekran 1): "Mat · 1. Ortak
  // Yazılı · 3 gün". Gün sayımı takvim günüyle (Europe/Istanbul); saat
  // yok, bu yüzden sunucuda hesaplanması sayıyı dondurmaz.
  const today = todayDateString()

  // Üç okuma birbirinden bağımsız; sırayla beklenince her öğrenci
  // sekmesine iki gidiş-dönüş ekliyordu (B1). Öğrenci bulunamazsa diğer
  // ikisi RLS altında boş döner ve sonuç atılır.
  const [{ data: student }, tagData, { data: nextExam }, focus, teacherProfile] = await Promise.all([
    supabase
      .from('students')
      .select('id, full_name, grade_level, exam_type, status, guardian_phone')
      .eq('id', studentId)
      .eq('workspace_id', workspaceId)
      .maybeSingle(),
    // Etiketler (159): tablo yoksa ya da okunamazsa bölüm çizilmez.
    loadStudentTags(supabase, workspaceId, [studentId]),
    supabase
      .from('student_exams')
      .select('id, name, exam_date, academic_scopes(name)')
      .eq('student_id', studentId)
      .eq('workspace_id', workspaceId)
      .gte('exam_date', today)
      .order('exam_date')
      .limit(1)
      .maybeSingle(),
    // Odak süresi (183, §5.1-5): öğrencinin beyan ettiği son 7 gün.
    loadStudentFocus(studentId),
    // Revize 3.2 S4: öğretmene özel profil (198); yoksa null.
    loadTeacherProfile(supabase, studentId),
  ])

  // Başka bir çalışma alanının öğrencisi RLS tarafından zaten süzülür;
  // burada 404 vermek, boş bir başlıkla açılan sekmelerden iyi.
  if (!student) notFound()

  const meta = [student.grade_level, student.exam_type].filter(Boolean).join(' · ')
  const p = teacherProfile
  const relation = p?.guardianRelation ? GUARDIAN_RELATION_LABEL[p.guardianRelation as keyof typeof GUARDIAN_RELATION_LABEL] : null
  const profileLine = [
    p?.guardianName ? `Veli: ${p.guardianName}${relation ? ` (${relation.toLocaleLowerCase('tr')})` : ''}` : null,
    p?.guardian2Name ? `2. veli: ${p.guardian2Name}` : null,
    p?.school ? `Okul: ${[p.school, p.schoolClass].filter(Boolean).join(' ')}` : p?.schoolClass ? `Şube: ${p.schoolClass}` : null,
    p?.prepSchool ? `Dershane/kurs: ${p.prepSchool}` : null,
  ].filter(Boolean)

  const examDays = nextExam
    ? Math.round((Date.parse(`${nextExam.exam_date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
    : null
  const examScope = nextExam
    ? ((Array.isArray(nextExam.academic_scopes) ? nextExam.academic_scopes[0] : nextExam.academic_scopes) as { name: string } | null)?.name
    : null

  return (
    <div className="flex min-h-full flex-col">
      {/* Başlık ve sekmeler SAYFA GÖVDESİNİN DIŞINDA: alttaki sayfa
          değişirken bu şerit yeniden çizilmez, "sayfa yeniden yükleniyor"
          hissi ortadan kalkar. */}
      {/* PRINT: Rapor ekranı yazdırılıyor. Öğrenci adı KAĞITTA KALMALI —
          artık sayfa başlığında tekrarlanmadığı için tek kaynağı bu şerit.
          Sekmeler ise kağıtta anlamsız; yalnız onlar gizleniyor. */}
      <div className="border-b bg-card/50 print:border-0 print:bg-transparent print:px-0">
        {/* Tek satır: öğrenci, sayaçlar, ana eylem; hepsi ortadan hizalı. Dar
            ekranda "Ödev ver" adın yanında kalır, sayaçlar alt satıra iner. */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-6 pb-2 pt-4 md:px-8">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <h1 className="text-lg font-semibold tracking-tight">{student.full_name}</h1>
          {meta && <p className="text-sm text-muted-foreground">{meta}</p>}
          {/* Revize 3.2 S4: veli telefonu önerilir; yoksa açıkça söylenir. */}
          {!student.guardian_phone && (
            <Link
              href={`/teacher/students/${studentId}/edit`}
              className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-700 hover:border-amber-500 dark:text-amber-300 print:hidden"
            >
              Veli telefonu eksik
            </Link>
          )}
          {nextExam && examDays !== null && (
            <Link
              href={`/teacher/students/${studentId}/sinavlar`}
              className="rounded-full border px-2 py-0.5 text-xs tabular-nums text-muted-foreground hover:border-foreground/30 print:hidden"
            >
              {[examScope, nextExam.name].filter(Boolean).join(' · ')} · {examDays === 0 ? 'bugün' : `${examDays} gün`}
            </Link>
          )}
          {focus.available && focus.minutes > 0 && (
            <span
              className="rounded-full border px-2 py-0.5 text-xs tabular-nums text-muted-foreground print:hidden"
              title="Öğrencinin çalışma sayacıyla kaydettiği süre (son 7 gün, kendi kaydı)"
            >
              Çalışma · {formatFocusMinutes(focus.minutes)}
            </span>
          )}
          {tagData && (
            <StudentTagPicker
              studentId={studentId}
              tags={tagData.tags}
              selected={tagData.byStudent.get(studentId) ?? []}
            />
          )}
          {student.status === 'archived' && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
              Arşivlendi
            </span>
          )}
          </div>
          <div className="order-last w-full min-w-0 min-[88rem]:order-none min-[88rem]:w-auto print:hidden">
          {/* R7/02: global üst şerit bu rotalarda çizilmiyor; rozetler
              öğrenci adının hizasına geçti. */}
          <StudentHeaderBadges
            licenseHref="/teacher/ayarlar"
            {...licenseBadgeProps(usage ?? null)}
          />
          </div>
          {/* ANA EYLEM TEK (web-ux-plan §7.2): her öğrenci ekranında aynı yerde. */}
          <div className="flex shrink-0 items-center gap-2 self-start print:hidden min-[88rem]:self-center">
            <Button size="sm" render={<Link href={`/teacher/students/${studentId}/homework/new`} />}>
              <Plus />
              Ödev ver
            </Button>
            <StudentMenu studentId={studentId} name={student.full_name} />
          </div>
        </div>
        {profileLine.length > 0 && (
          // Yalnız öğretmen görür (198); yazdırılan raporda yer almaz.
          <p className="px-6 pb-2 text-xs text-muted-foreground md:px-8 print:hidden">{profileLine.join(' · ')}</p>
        )}
        <div className="print:hidden">
          {/* Suspense: StudentTabs useSearchParams okuyor (aktif sekme
              Genel Bakış rotasında ?sekme= ile belirleniyor) ve Next bunu
              bir sınır olmadan prerender etmeyi reddediyor. Yedek olarak
              şeridin yüksekliği kadar boşluk: sekmeler bir an sonra
              geldiğinde sayfa zıplamasın. */}
          <Suspense fallback={<div className="h-[41px] border-b" />}>
            <StudentTabs studentId={studentId} />
          </Suspense>
        </div>
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
