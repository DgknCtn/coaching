import type { Metadata } from 'next'
import { ClipboardCheck } from 'lucide-react'
import { EmptyState } from '@/components/shared/empty-state'
import { getTeacherContext } from '@/lib/workspace'
import { loadScopeCandidates, loadStudentExams } from '@iz/shared/loaders/student-exams'
import { loadExamTopicTable } from '@iz/shared/loaders/exam-topic-table'
import { TopicTable } from './topic-table'
import { AddExamDialog } from './add-exam-dialog'
import { ExamCard } from './exam-card'
import { loadMockExams } from '@iz/shared/loaders/mock-exams'
import { MockExamSection } from './mock-exam-section'
import { AddMockExamDialog } from './add-mock-exam-dialog'
import type { MockExamType } from '@iz/shared/mock-exams'

export const metadata: Metadata = { title: 'Sınavlar' }
export const dynamic = 'force-dynamic'

// SINAVLAR (İz Revize 3.0): okul sınavı, sonucu ve sınavın kapsadığı
// konularda yapılan çalışma. Sonuç bir kanıttır, hüküm değildir: ekran
// sayıları yan yana koyar, yorum üretmez.

export default async function StudentExamsPage({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = await params
  const { supabase, workspaceId } = await getTeacherContext()
  const [exams, scopes, mock, { data: student }] = await Promise.all([
    loadStudentExams(supabase, workspaceId, studentId),
    loadScopeCandidates(supabase, workspaceId, studentId),
    loadMockExams(supabase, studentId),
    supabase.from('students').select('exam_type').eq('id', studentId).maybeSingle(),
  ])
  // Deneme türü varsayılanı: öğrencinin sınav türü (LGS öğrencisinde LGS).
  const defaultMockType: MockExamType = String(student?.exam_type ?? '').toUpperCase().includes('LGS') ? 'LGS' : 'TYT'
  const lastTargets: Partial<Record<MockExamType, number>> = {}
  for (const e of mock.exams) if (e.targetNet !== null && lastTargets[e.examType] === undefined) lastTargets[e.examType] = e.targetNet
  // Konu tablosu her sınav için (Ekran 4); yeni veri girilmez, İz'deki
  // müfredat, eşleme, ödev ve onay kayıtlarından kurulur.
  const tables = await Promise.all(exams.map(e => loadExamTopicTable(supabase, workspaceId, studentId, e)))
  const topics = scopes.flatMap(s => s.items.map(i => ({ id: i.topicId, name: i.name })))
  const uniqTopics = [...new Map(topics.map(t => [t.id, t])).values()]

  return (
    <div className="max-w-5xl space-y-6 p-6 md:p-8">
      {/* DENEME KARNESİ (181). Tablo henüz yoksa bölüm hiç çizilmez. */}
      {mock.available && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold">Deneme karnesi</h2>
            <AddMockExamDialog studentId={studentId} defaultType={defaultMockType} lastTargets={lastTargets} />
          </div>
          <MockExamSection exams={mock.exams} studentId={studentId} />
        </section>
      )}
      {mock.available && <h2 className="border-t pt-6 text-base font-semibold">Okul sınavları</h2>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-sm text-muted-foreground">
          Okul sınavını ve sonucunu girin; İz, sınavın kapsadığı konularda sınava kadar yapılan çalışmayı yanında gösterir.
        </p>
        <AddExamDialog studentId={studentId} scopes={scopes} />
      </div>
      {scopes.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Sınav eklemek için önce öğrenciye Akademik Akış&apos;tan bir müfredat planı kurun; sınavın kapsamı oradan önerilir.
        </p>
      )}
      {exams.length === 0 ? (
        <div className="rounded-lg border bg-card">
          <EmptyState icon={ClipboardCheck} title="Henüz sınav yok" description="Okul sınavını ekleyin; sonucu sınavdan sonra aynı kayda girersiniz." />
        </div>
      ) : (
        <div className="space-y-4">
          {exams.map((exam, i) => (
            <ExamCard key={exam.id} exam={exam} studentId={studentId} workspaceId={workspaceId} topics={uniqTopics}>
              <TopicTable
                table={tables[i]}
                examDate={exam.examDate}
                overall={exam.score === null ? null : { got: exam.score, max: exam.maxScore }}
              />
            </ExamCard>
          ))}
        </div>
      )}
    </div>
  )
}
