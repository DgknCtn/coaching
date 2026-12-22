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
import { suggestTopicForOutcome } from '@/lib/topic-relevance'
import { formatDateTr } from '@/lib/format'
import { groupQuestions, parseExamPaste, questionTotals, type ExamQuestionInput } from '@iz/shared/exam-paste'
import type { StudentExam } from '@iz/shared/loaders/student-exams'
import { matchOutcome } from '@iz/shared/curriculum-match'
import { saveExamResultAction } from './actions'

// SONUÇ GİRİŞİ (Revize 3.0 · Ekran 2): zorunlu olan yalnız puan.
// Sınıf ortalaması boşsa "bilinmiyor" (0 değil). Dosya yalnız ek olarak
// saklanır; soru dökümü OYSS Excel'inden yapıştırılır. Her soru bir
// kapsam konusuna bağlanır: öneri yalnız ipucu, seçimi öğretmen yapar.

export type TopicOption = { id: string; name: string }
/** Sınavın temalarındaki resmî çıktılar (188). */
export type OutcomeOption = { id: string; themeId: string; code: string; text: string | null }

type Q = ExamQuestionInput & { topicId: string | null; outcomeId?: string | null }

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
  outcomes = [],
  prominent = false,
}: {
  exam: StudentExam
  studentId: string
  workspaceId: string
  topics: TopicOption[]
  outcomes?: OutcomeOption[]
  /** Sıradaki adım kutusunda büyük, birincil düğme. */
  prominent?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [pending, start] = useTransition()
  const [score, setScore] = useState(exam.score === null ? '' : String(exam.score))
  const [avg, setAvg] = useState(exam.classAverage === null ? '' : String(exam.classAverage))
  const [file, setFile] = useState<File | null>(null)
  const [paste, setPaste] = useState('')
  const scopeTopics0 = topics.filter(t => exam.topicIds.includes(t.id))
  // Konusu boş soruya kapsamdan öneri SEÇİLİ gelir; öğretmen kaydetmeden
  // değiştirebilir. Hangi seçimin öneri olduğu ekranda yazar.
  const suggest = (qs: Q[]) => {
    const auto = new Set<number>()
    const autoOutcome = new Map<number, 'code' | 'text'>()
    const out = qs.map(q => {
      let next = q
      if (!q.topicId && q.outcomeText) {
        const t = suggestTopicForOutcome(q.outcomeText, scopeTopics0)
        if (t) {
          auto.add(q.questionNo)
          next = { ...next, topicId: t.id }
        }
      }
      // Resmî çıktı: önce koddan, sonra metinden (188). Öneri seçili gelir.
      if (outcomes.length && !q.outcomeId && q.outcomeText) {
        const m = matchOutcome(q.outcomeText, outcomes)
        if (m) {
          autoOutcome.set(q.questionNo, m.by)
          next = { ...next, outcomeId: m.outcome.id }
        }
      }
      return next
    })
    return { out, auto, autoOutcome }
  }
  const initial = suggest(exam.questions.map(q => ({ ...q })))
  const [questions, setQuestions] = useState<Q[]>(initial.out)
  const [autoPicked, setAutoPicked] = useState<Set<number>>(initial.auto)
  const [autoOutcome, setAutoOutcome] = useState<Map<number, 'code' | 'text'>>(initial.autoOutcome)
  const [pasteErrors, setPasteErrors] = useState<string[]>([])
  const scopeTopics = scopeTopics0
  const totals = questionTotals(questions)

  function readPaste() {
    const rows = parseExamPaste(paste)
    const ok = rows.flatMap(r => (r.ok ? [r.question] : []))
    setPasteErrors(rows.flatMap(r => (r.ok ? [] : [`${r.line}. satır: ${r.error}`])))
    const next = suggest(
      ok.map(q => {
        const prev = questions.find(p => p.questionNo === q.questionNo)
        return { ...q, topicId: prev?.topicId ?? null, outcomeId: prev?.outcomeId ?? null }
      })
    )
    setQuestions(next.out)
    setAutoPicked(next.auto)
    setAutoOutcome(next.autoOutcome)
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
        // Çıktı kolonu yalnız resmî müfredat varken gönderilir (188 öncesi
        // veritabanında kayıt bozulmasın).
        questions: outcomes.length
          ? questions.map(q => ({ ...q, outcomeId: q.outcomeId ?? null }))
          : questions.map(({ outcomeId: _o, ...q }) => q),
      })
      if (r.error !== undefined) return void toast.error(r.error)
      if (r.warning) toast.warning(r.warning)
      else toast.success('Sonuç kaydedildi.')
      setOpen(false)
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button size={prominent ? 'sm' : 'xs'} variant={prominent ? 'default' : 'outline'}>
            {exam.score === null ? 'Sonuç ekle' : 'Sonucu düzenle'}
          </Button>
        }
      />
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{exam.score === null ? 'Sonuç ekle' : 'Sonucu düzenle'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-5">
          <p className="text-sm text-muted-foreground">
            {exam.scopeName} · {exam.name} · {formatDateTr(exam.examDate)}
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
              <p className="text-xs text-muted-foreground">
                Konu tablosundaki &quot;Sınav&quot; sütunu için her öğrenme çıktısını bir müfredat konusuna bağlayın
                {outcomes.length > 0 ? ' ve resmî öğrenme çıktısını seçin' : ''}. Uygun olan önerilerek seçili gelir; değiştirebilirsiniz.
              </p>
              <ul className="divide-y rounded-md border">
                {groupQuestions(questions).map(g => {
                  const first = questions.find(q => q.questionNo === g.questionNos[0])!
                  const auto = g.questionNos.every(n => autoPicked.has(n)) && !!first.topicId
                  return (
                    <li key={`${g.key}-${g.range}`} className="grid grid-cols-1 gap-2 px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_220px] sm:items-start">
                      <div className="min-w-0">
                        <p className="text-xs tabular-nums text-muted-foreground">
                          {g.questionNos.length > 1 ? `${g.range}. sorular` : `${g.range}. soru`} · {g.got ?? '?'} / {g.max} puan
                        </p>
                        <p className="text-sm leading-5">{g.outcomeText ?? '—'}</p>
                      </div>
                      <div>
                        <NativeSelect
                          aria-label={`${g.range}. soruların konusu`}
                          value={first.topicId ?? ''}
                          onChange={e => {
                            const id = e.target.value || null
                            setQuestions(prev => prev.map(p => (g.questionNos.includes(p.questionNo) ? { ...p, topicId: id } : p)))
                            setAutoPicked(prev => new Set([...prev].filter(n => !g.questionNos.includes(n))))
                          }}
                        >
                          <option value="">Konu seçin</option>
                          {scopeTopics.map(t => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </NativeSelect>
                        {auto && <p className="mt-1 text-[11px] text-muted-foreground">Önerildi · kontrol edin</p>}
                        {outcomes.length > 0 && (
                          <>
                            <NativeSelect
                              className="mt-2"
                              aria-label={`${g.range}. soruların öğrenme çıktısı`}
                              value={first.outcomeId ?? ''}
                              onChange={e => {
                                const id = e.target.value || null
                                setQuestions(prev => prev.map(p => (g.questionNos.includes(p.questionNo) ? { ...p, outcomeId: id } : p)))
                                setAutoOutcome(prev => new Map([...prev].filter(([n]) => !g.questionNos.includes(n))))
                              }}
                            >
                              <option value="">Öğrenme çıktısı seçin</option>
                              {outcomes.map(o => (
                                <option key={o.id} value={o.id}>
                                  {o.code}
                                  {o.text ? ` — ${o.text}` : ''}
                                </option>
                              ))}
                            </NativeSelect>
                            {first.outcomeId && autoOutcome.has(first.questionNo) && (
                              <p className="mt-1 text-[11px] text-muted-foreground">
                                {autoOutcome.get(first.questionNo) === 'code' ? 'Koddan bulundu' : 'Metin benzerliğiyle önerildi · kontrol edin'}
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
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
