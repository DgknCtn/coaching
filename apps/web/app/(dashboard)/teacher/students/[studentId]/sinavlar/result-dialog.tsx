'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { createClient } from '@/lib/supabase/client'
import { suggestTopics } from '@/lib/topic-relevance'
import { formatDateTr } from '@/lib/format'
import { parseExamPaste, questionTotals, type ExamQuestionInput } from '@iz/shared/exam-paste'
import type { StudentExam } from '@iz/shared/loaders/student-exams'
import { saveExamResultAction } from './actions'

// SONUÇ GİRİŞİ (Revize 3.0 · Ekran 2): zorunlu olan yalnız puan.
// Sınıf ortalaması boşsa "bilinmiyor" (0 değil). Dosya yalnız ek olarak
// saklanır; soru dökümü OYSS Excel'inden yapıştırılır. Her soru bir
// kapsam konusuna bağlanır: öneri yalnız ipucu, seçimi öğretmen yapar.

export type TopicOption = { id: string; name: string }

type Q = ExamQuestionInput & { topicId: string | null }

const parseNum = (s: string) => {
  const t = s.trim().replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : NaN
}

export function ResultDialog({
  exam,
  studentId,
  workspaceId,
  topics,
}: {
  exam: StudentExam
  studentId: string
  workspaceId: string
  topics: TopicOption[]
}) {
  const [open, setOpen] = useState(false)
  const [pending, start] = useTransition()
  const [score, setScore] = useState(exam.score === null ? '' : String(exam.score))
  const [avg, setAvg] = useState(exam.classAverage === null ? '' : String(exam.classAverage))
  const [file, setFile] = useState<File | null>(null)
  const [paste, setPaste] = useState('')
  const [questions, setQuestions] = useState<Q[]>(exam.questions.map(q => ({ ...q })))
  const [pasteErrors, setPasteErrors] = useState<string[]>([])
  const scopeTopics = topics.filter(t => exam.topicIds.includes(t.id))
  const totals = questionTotals(questions)

  function readPaste() {
    const rows = parseExamPaste(paste)
    const ok = rows.flatMap(r => (r.ok ? [r.question] : []))
    setPasteErrors(rows.flatMap(r => (r.ok ? [] : [`${r.line}. satır: ${r.error}`])))
    setQuestions(ok.map(q => ({ ...q, topicId: questions.find(p => p.questionNo === q.questionNo)?.topicId ?? null })))
    if (ok.length && !score) {
      const t = questionTotals(ok)
      if (t.got !== null) setScore(String(t.got))
    }
  }

  function save() {
    const s = parseNum(score)
    const a = parseNum(avg)
    if (s === null || Number.isNaN(s)) return toast.error('Puanı girin.')
    if (Number.isNaN(a)) return toast.error('Sınıf ortalaması sayı olmalı ya da boş kalmalı.')
    start(async () => {
      let filePath: string | undefined
      if (file) {
        const ext = (file.name.split('.').pop() ?? 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5)
        filePath = `${workspaceId}/${studentId}/${crypto.randomUUID()}.${ext}`
        const { error } = await createClient().storage.from('exam-files').upload(filePath, file, { contentType: file.type || undefined })
        if (error) {
          toast.error('Dosya yüklenemedi; PDF, Excel ya da görsel olmalı (en çok 10 MB).')
          return
        }
      }
      const r = await saveExamResultAction(studentId, {
        examId: exam.id,
        score: s,
        classAverage: a,
        source: questions.length || file ? 'OYSS' : 'manual',
        filePath,
        questions,
      })
      if (r.error !== undefined) return void toast.error(r.error)
      if (r.warning) toast.warning(r.warning)
      else toast.success('Sonuç kaydedildi.')
      setOpen(false)
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="xs" variant="outline">{exam.score === null ? 'Sonuç ekle' : 'Sonucu düzenle'}</Button>} />
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{exam.score === null ? 'Sonuç ekle' : 'Sonucu düzenle'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-5">
          <p className="text-sm text-muted-foreground">
            {exam.scopeName} · {exam.name} · {formatDateTr(exam.examDate)}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="exam-score">Puan (100 üzerinden)</Label>
              <Input id="exam-score" inputMode="decimal" value={score} onChange={e => setScore(e.target.value)} placeholder="ör. 56" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exam-avg">Sınıf ortalaması (isteğe bağlı)</Label>
              <Input id="exam-avg" inputMode="decimal" value={avg} onChange={e => setAvg(e.target.value)} placeholder="Bilinmiyor" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="exam-file">Dosya (isteğe bağlı)</Label>
            <Input
              id="exam-file"
              type="file"
              className="h-auto py-1.5 file:mr-3 file:rounded-md file:border file:border-input file:bg-muted file:px-2.5 file:py-1 file:text-xs file:font-medium"
              accept=".pdf,.xlsx,.xls,.csv,image/png,image/jpeg"
              onChange={e => setFile(e.target.files?.[0] ?? null)}
            />
            {exam.filePath && !file && <p className="text-xs text-muted-foreground">Bu sınava daha önce bir dosya eklendi.</p>}
          </div>
          <div className="space-y-1.5">
            <div className="flex items-end justify-between gap-3">
              <Label htmlFor="exam-paste">Soru dökümü (isteğe bağlı)</Label>
              <Button size="xs" variant="outline" disabled={!paste.trim()} onClick={readPaste}>
                Dökümü oku
              </Button>
            </div>
            <Textarea id="exam-paste" rows={4} value={paste} onChange={e => setPaste(e.target.value)} placeholder="1&#9;Dik üçgende trigonometrik oranlar&#9;15&#9;2" />
            <p className="text-xs text-muted-foreground">
              OYSS raporundaki soru tablosunu Excel&apos;den kopyalayıp yapıştırın: soru no, öğrenme çıktısı, en yüksek puan, alınan puan.
            </p>
            {pasteErrors.length > 0 && (
              <ul className="text-xs text-destructive-foreground">
                {pasteErrors.map(e => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
          </div>
          {questions.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium">
                Soru dökümü · kontrol edin
                <span className="ml-2 text-xs font-normal text-muted-foreground tabular-nums">
                  Toplam {totals.got ?? '?'} / {totals.max}
                  {totals.got !== null && parseNum(score) !== null && Math.abs(totals.got - (parseNum(score) ?? 0)) > 0.01
                    ? ' · puanla tutmuyor'
                    : totals.got !== null && score
                      ? ' · puanla tutuyor'
                      : ''}
                </span>
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="text-muted-foreground">
                    <tr>
                      <th className="py-1 text-left font-medium">Soru</th>
                      <th className="py-1 text-left font-medium">Öğrenme çıktısı</th>
                      <th className="py-1 text-left font-medium">Konu</th>
                      <th className="py-1 text-right font-medium">Alınan / en yüksek</th>
                    </tr>
                  </thead>
                  <tbody>
                    {questions.map((q, i) => {
                      const hint = !q.topicId && q.outcomeText ? suggestTopics(q.outcomeText, scopeTopics, 1)[0]?.topic : undefined
                      return (
                        <tr key={q.questionNo} className="border-t align-top">
                          <td className="py-1.5 pr-2 tabular-nums">{q.questionNo}</td>
                          <td className="py-1.5 pr-2">{q.outcomeText ?? '—'}</td>
                          <td className="py-1.5 pr-2">
                            <NativeSelect
                              aria-label={`${q.questionNo}. sorunun konusu`}
                              value={q.topicId ?? ''}
                              onChange={e =>
                                setQuestions(prev => prev.map((p, j) => (j === i ? { ...p, topicId: e.target.value || null } : p)))
                              }
                            >
                              <option value="">Konu seçin</option>
                              {scopeTopics.map(t => (
                                <option key={t.id} value={t.id}>
                                  {t.name}
                                </option>
                              ))}
                            </NativeSelect>
                            {hint && <p className="mt-0.5 text-[11px] text-muted-foreground">Öneri: {hint.name}</p>}
                          </td>
                          <td className="py-1.5 text-right tabular-nums">
                            {q.points ?? '?'} / {q.maxPoints}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <Button size="xs" variant="ghost" onClick={() => setQuestions([])}>
                Dökümü kaldır
              </Button>
            </div>
          )}
          <div className="flex justify-end border-t pt-4">
            <Button disabled={pending} onClick={save}>
              {pending && <Loader2 className="animate-spin" />}
              Kaydet
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
