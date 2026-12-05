'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { FileText, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatDateTr } from '@/lib/format'
import { questionTotals } from '@iz/shared/exam-paste'
import type { StudentExam } from '@iz/shared/loaders/student-exams'
import { deleteExamAction, examFileUrlAction } from './actions'
import { ResultDialog, type TopicOption } from './result-dialog'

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
  children,
}: {
  exam: StudentExam
  studentId: string
  workspaceId: string
  topics: TopicOption[]
  children?: React.ReactNode
}) {
  const [pending, start] = useTransition()
  const [confirming, setConfirming] = useState(false)
  const topicName = new Map(topics.map(t => [t.id, t.name]))
  const totals = questionTotals(exam.questions)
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
          <ResultDialog exam={exam} studentId={studentId} workspaceId={workspaceId} topics={topics} />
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

        {exam.questions.length > 0 ? (
          <div className="space-y-2">
            <div
              className="flex h-6 w-full overflow-hidden rounded border"
              role="img"
              aria-label={`Soru dökümü: ${exam.questions.map(q => `${q.questionNo}. soru ${q.points ?? '?'} / ${q.maxPoints}`).join(', ')}`}
            >
              {exam.questions.map(q => (
                <div
                  key={q.questionNo}
                  className="relative h-full border-r last:border-r-0"
                  style={{ width: `${(q.maxPoints / totals.max) * 100}%` }}
                  title={`${q.questionNo}. soru · ${q.points ?? '?'} / ${q.maxPoints}`}
                >
                  <div className="h-full bg-primary/70" style={{ width: `${q.points === null ? 0 : (q.points / q.maxPoints) * 100}%` }} />
                </div>
              ))}
            </div>
            <ul className="grid gap-1 text-xs sm:grid-cols-2">
              {exam.questions.map(q => (
                <li key={q.questionNo} className="flex justify-between gap-3">
                  <span className="min-w-0 truncate">
                    {q.questionNo}. {q.topicId ? topicName.get(q.topicId) : (q.outcomeText ?? 'Soru')}
                  </span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {q.points === null ? '?' : fmt(q.points)} / {fmt(q.maxPoints)}
                  </span>
                </li>
              ))}
            </ul>
            {exam.questions.some(q => q.recommendationText) && (
              <ul className="space-y-1 text-xs text-muted-foreground">
                {exam.questions
                  .filter(q => q.recommendationText)
                  .map(q => (
                    <li key={q.questionNo}>
                      <Badge variant="outline" className="mr-1.5">
                        EBA
                      </Badge>
                      {q.questionNo}. soru: {q.recommendationText}
                    </li>
                  ))}
              </ul>
            )}
          </div>
        ) : null}
        {children}
      </div>
    </article>
  )
}
