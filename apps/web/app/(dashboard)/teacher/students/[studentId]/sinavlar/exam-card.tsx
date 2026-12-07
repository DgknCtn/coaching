'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { FileText, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatDateTr } from '@/lib/format'
import { groupQuestions } from '@iz/shared/exam-paste'
import type { StudentExam } from '@iz/shared/loaders/student-exams'
import { deleteExamAction, examFileUrlAction } from './actions'
import { ResultDialog, type OutcomeOption, type TopicOption } from './result-dialog'
import type { CurriculumCourse } from '@iz/shared/curriculum-catalog'
import { ExamThemesDialog } from './exam-themes-dialog'
import { ScoreBreakdown } from './score-breakdown'

// SONUÇ KARTI (Revize 3.0 · Ekran 3): sınavın kimliği, büyük puan, soru
// dökümü varsa 100 puanlık şerit. Eksik bilgi açıkça yazılır; boş, sıfır
// değildir. OYSS'nin öneri metinleri "EBA" etiketiyle, öğretmen yorumundan
// ayrı durur. Otomatik yorum yok.

const fmt = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })

export function ExamCard({
  exam,
  studentId,
  workspaceId,
  topics,
  courses = [],
  outcomes = [],
  suggestedThemeIds,
  scopeCourseId,
  children,
}: {
  exam: StudentExam
  studentId: string
  workspaceId: string
  topics: TopicOption[]
  /** Resmî müfredat (186/188); boşsa tema düğmesi çizilmez. */
  courses?: CurriculumCourse[]
  /** Sınavın temalarındaki çıktılar (sonuç girişinde eşleme için). */
  outcomes?: OutcomeOption[]
  suggestedThemeIds?: string[]
  scopeCourseId?: string
  children?: React.ReactNode
}) {
  const [pending, start] = useTransition()
  const [confirming, setConfirming] = useState(false)
  const topicName = new Map(topics.map(t => [t.id, t.name]))
  const upcoming = exam.score === null

  const openFile = () =>
    start(async () => {
      const r = await examFileUrlAction(exam.filePath!)
      if (r.url) window.open(r.url, '_blank', 'noopener')
      else toast.error(r.error ?? 'Dosya açılamadı.')
    })

  return (
    <article className="rounded-lg border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5">
        <div className="min-w-0">
          <p className="font-medium leading-6">{exam.name}</p>
          <p className="text-xs leading-5 text-muted-foreground">
            Okul sınavı · {exam.scopeName} · {formatDateTr(exam.examDate)}
            {exam.source === 'OYSS' ? ' · OYSS' : ''}
            {' · '}
            {exam.classAverage === null ? 'Ortalama: raporda yok' : `Sınıf ortalaması: ${fmt(exam.classAverage)}`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {exam.filePath && (
            <Button size="xs" variant="ghost" disabled={pending} onClick={openFile}>
              <FileText className="size-3" /> Dosya
            </Button>
          )}
          {courses.length > 0 && (
            <ExamThemesDialog studentId={studentId} examId={exam.id} scopeName={exam.scopeName} themeIds={exam.themeIds ?? []} courses={courses} suggestedThemeIds={suggestedThemeIds} scopeCourseId={scopeCourseId} />
          )}
          <ResultDialog exam={exam} studentId={studentId} workspaceId={workspaceId} topics={topics} outcomes={outcomes} />
          {confirming ? (
            <>
              <Button
                size="xs"
                variant="destructive"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await deleteExamAction(studentId, exam.id)
                    if (r.error) toast.error(r.error)
                    else toast.success('Sınav silindi.')
                  })
                }
              >
                Sil
              </Button>
              <Button size="xs" variant="ghost" onClick={() => setConfirming(false)}>
                Vazgeç
              </Button>
            </>
          ) : (
            <Button size="xs" variant="ghost" aria-label="Sınavı sil" onClick={() => setConfirming(true)}>
              <Trash2 className="size-3" />
            </Button>
          )}
        </div>
      </header>

      <div className="space-y-5 px-5 py-5">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          {upcoming ? (
            <p className="text-sm text-muted-foreground">Sonuç henüz girilmedi.</p>
          ) : (
            <p className="tabular-nums leading-none">
              <span className="text-3xl font-semibold tracking-tight">{fmt(exam.score!)}</span>
              <span className="text-muted-foreground"> / {fmt(exam.maxScore)}</span>
            </p>
          )}
          {!upcoming && exam.questions.length === 0 && <p className="text-xs text-muted-foreground">Soru dökümü girilmedi; konu başarısı için OYSS tablosunu ekleyin.</p>}
        </div>

        {exam.questions.length > 0 && <ScoreBreakdown groups={groupQuestions(exam.questions)} topicName={topicName} />}
        {children}
      </div>
    </article>
  )
}
