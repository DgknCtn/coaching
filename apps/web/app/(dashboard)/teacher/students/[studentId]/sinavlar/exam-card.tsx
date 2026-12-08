'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { ChevronDown, FileText, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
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
//
// KATLANIR: bütün sınavlar açık dizildiğinde sayfa birkaç ekran boyu
// tablodan oluşuyordu. Başlık satırı tarihi, durumu ve puanı tek bakışta
// verir; ayrıntı tıklanınca açılır. Sıradaki adım (sonucu gir, müfredata
// bağla) kartın içinde ayrı bir kutuda yazar.

const fmt = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })

/** Sınav günü ile bugün arasındaki gün farkı (sunucuda hesaplanır). */
export type ExamTiming = { kind: 'done' } | { kind: 'upcoming'; days: number } | { kind: 'today' } | { kind: 'awaiting'; days: number }

const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']

function StatusBadge({ timing }: { timing: ExamTiming }) {
  if (timing.kind === 'done') return <Badge variant="success">Sonuç girildi</Badge>
  if (timing.kind === 'today') return <Badge variant="info">Bugün</Badge>
  if (timing.kind === 'upcoming') return <Badge variant="neutral">{timing.days} gün sonra</Badge>
  return <Badge variant="warning">Sonuç bekleniyor</Badge>
}

export function ExamCard({
  exam,
  studentId,
  workspaceId,
  topics,
  courses = [],
  outcomes = [],
  suggestedThemeIds,
  scopeCourseId,
  timing,
  defaultOpen = false,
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
  timing: ExamTiming
  defaultOpen?: boolean
  children?: React.ReactNode
}) {
  const [pending, start] = useTransition()
  const [confirming, setConfirming] = useState(false)
  const [open, setOpen] = useState(defaultOpen)
  const topicName = new Map(topics.map(t => [t.id, t.name]))
  const upcoming = exam.score === null
  const [y, m, d] = exam.examDate.split('-').map(Number)
  const linkable = courses.length > 0
  const unlinked = linkable && !(exam.themeIds?.length)
  // Sıradaki adım kutusundaki düğme üst sırada TEKRAR çizilmez.
  const resultStep = (timing.kind === 'awaiting' || timing.kind === 'today') && upcoming
  const linkStep = unlinked && !upcoming

  const openFile = () =>
    start(async () => {
      const r = await examFileUrlAction(exam.filePath!)
      if (r.url) window.open(r.url, '_blank', 'noopener')
      else toast.error(r.error ?? 'Dosya açılamadı.')
    })

  return (
    <article className={cn('overflow-hidden rounded-xl border bg-card transition-shadow', open && 'shadow-sm')}>
      <div className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap">
        <button
          type="button"
          onClick={() => setOpen(v => !v)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          {/* Takvim yaprağı: tarih listede ilk okunan şey. */}
          <span
            className={cn(
              'flex w-12 shrink-0 flex-col items-center rounded-lg border py-1 leading-none',
              timing.kind === 'upcoming' || timing.kind === 'today' ? 'border-primary/30 bg-primary/5' : 'bg-muted/40'
            )}
          >
            <span className="text-lg font-semibold tabular-nums">{d}</span>
            <span className="mt-0.5 text-[10px] font-medium uppercase text-muted-foreground">
              {MONTHS[m - 1]} {String(y).slice(2)}
            </span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="truncate font-medium">{exam.name}</span>
              <StatusBadge timing={timing} />
            </span>
            <span className="mt-0.5 block truncate text-xs text-muted-foreground">
              {exam.scopeName}
              {exam.source === 'OYSS' ? ' · OYSS' : ''}
              {exam.classAverage !== null ? ` · Sınıf ort. ${fmt(exam.classAverage)}` : ''}
            </span>
          </span>
          {!upcoming && (
            <span className="shrink-0 text-right tabular-nums leading-none">
              <span className="text-2xl font-semibold tracking-tight">{fmt(exam.score!)}</span>
              <span className="text-sm text-muted-foreground"> / {fmt(exam.maxScore)}</span>
            </span>
          )}
          <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden />
        </button>
      </div>

      {open && (
        <div className="space-y-5 border-t px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-center gap-1.5">
            {!resultStep && <ResultDialog exam={exam} studentId={studentId} workspaceId={workspaceId} topics={topics} outcomes={outcomes} />}
            {linkable && !linkStep && (
              <ExamThemesDialog
                studentId={studentId}
                examId={exam.id}
                scopeName={exam.scopeName}
                themeIds={exam.themeIds ?? []}
                courses={courses}
                suggestedThemeIds={suggestedThemeIds}
                scopeCourseId={scopeCourseId}
              />
            )}
            {exam.filePath && (
              <Button size="xs" variant="ghost" disabled={pending} onClick={openFile}>
                <FileText className="size-3" /> Dosya
              </Button>
            )}
            <span className="ml-auto" />
            {confirming ? (
              <>
                <span className="text-xs text-muted-foreground">Sınav ve sonucu silinsin mi?</span>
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
              <Button size="xs" variant="ghost" className="text-muted-foreground" onClick={() => setConfirming(true)}>
                <Trash2 className="size-3" /> Sil
              </Button>
            )}
          </div>

          {/* SIRADAKİ ADIM: öğretmen ne yapacağını tablodan çıkarmak
              zorunda kalmasın. */}
          {resultStep && (
            <NextStep text="Sınav yapıldı. Puanı ve varsa OYSS soru dökümünü girin; konu ve çıktı başarısı onunla hesaplanır.">
              <ResultDialog exam={exam} studentId={studentId} workspaceId={workspaceId} topics={topics} outcomes={outcomes} prominent />
            </NextStep>
          )}
          {timing.kind === 'upcoming' && (
            <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
              Sınava {timing.days} gün var. Aşağıda sınavın kapsadığı konularda bugüne kadar yapılan çalışma görünüyor; sonucu sınavdan sonra bu karta girersiniz.
            </p>
          )}
          {linkStep && (
            <NextStep text="Sınav resmî müfredata bağlı değil. Bağlarsanız sonuç tema ve öğrenme çıktısı düzeyinde, kitaptaki çalışmanın yanında görünür.">
              <ExamThemesDialog
                studentId={studentId}
                examId={exam.id}
                scopeName={exam.scopeName}
                themeIds={[]}
                courses={courses}
                suggestedThemeIds={suggestedThemeIds}
                scopeCourseId={scopeCourseId}
                prominent
              />
            </NextStep>
          )}

          {!upcoming && exam.questions.length === 0 && (
            <p className="text-xs text-muted-foreground">Soru dökümü girilmedi; konu başarısı için OYSS tablosunu “Sonucu düzenle”den ekleyin.</p>
          )}
          {exam.questions.length > 0 && <ScoreBreakdown groups={groupQuestions(exam.questions)} topicName={topicName} />}
          {children}
        </div>
      )}
    </article>
  )
}

function NextStep({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-primary/25 bg-primary/5 px-4 py-3">
      <p className="min-w-0 flex-1 text-sm">
        <span className="font-medium">Sıradaki adım · </span>
        {text}
      </p>
      {children}
    </div>
  )
}
