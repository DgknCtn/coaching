'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Loader2, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { MOCK_EXAM_TYPES, MOCK_SUBJECTS, netFor, type MockExamType } from '@iz/shared/mock-exams'
import { createMockExamAction } from './actions'

// DENEME EKLE (181, S4-1): tür seçilince o türün dersleri açılır; D/Y/B
// girildikçe net anında hesaplanır (veritabanı aynı kuralla yeniden
// üretir). Boş bırakılan ders kaydedilmez — o ders çözülmemiş demektir.

type Row = { correct: string; wrong: string; blank: string }
const empty: Row = { correct: '', wrong: '', blank: '' }
const num = (s: string) => (s.trim() === '' ? 0 : Number(s))
const fmt = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })

export function AddMockExamDialog({
  studentId,
  defaultType,
  lastTargets,
}: {
  studentId: string
  defaultType: MockExamType
  /** Tür başına son hedef net — yeni denemede önceden dolu gelir. */
  lastTargets: Partial<Record<MockExamType, number>>
}) {
  const [open, setOpen] = useState(false)
  const [pending, start] = useTransition()
  const [type, setType] = useState<MockExamType>(defaultType)
  const [name, setName] = useState('')
  const [date, setDate] = useState('')
  const [target, setTarget] = useState(lastTargets[defaultType]?.toString() ?? '')
  const [rows, setRows] = useState<Record<string, Row>>({})

  const subjects = MOCK_SUBJECTS[type]
  const row = (k: string) => rows[k] ?? empty
  const total = subjects.reduce((sum, s) => sum + netFor(type, num(row(s.key).correct), num(row(s.key).wrong)), 0)

  function setCell(key: string, field: keyof Row, value: string) {
    setRows(r => ({ ...r, [key]: { ...(r[key] ?? empty), [field]: value } }))
  }

  function changeType(t: MockExamType) {
    setType(t)
    setRows({})
    setTarget(lastTargets[t]?.toString() ?? '')
  }

  function save() {
    start(async () => {
      const r = await createMockExamAction({
        studentId,
        examType: type,
        name,
        examDate: date,
        targetNet: target.trim() === '' ? null : Number(target.replace(',', '.')),
        subjects: subjects.map(s => ({
          subject: s.key,
          correct: num(row(s.key).correct),
          wrong: num(row(s.key).wrong),
          blank: num(row(s.key).blank),
        })),
      })
      if (r.error) return void toast.error(r.error)
      toast.success('Deneme eklendi.')
      setOpen(false)
      setName('')
      setDate('')
      setRows({})
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button size="sm" variant="outline">
            <Plus /> Deneme ekle
          </Button>
        }
      />
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Deneme ekle</DialogTitle>
        </DialogHeader>
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="mock-type">Tür</Label>
              <NativeSelect id="mock-type" value={type} onChange={e => changeType(e.target.value as MockExamType)}>
                {MOCK_EXAM_TYPES.map(t => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mock-date">Tarih</Label>
              <Input id="mock-date" type="date" value={date} onChange={e => setDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mock-target">Hedef net</Label>
              <Input id="mock-target" inputMode="decimal" value={target} onChange={e => setTarget(e.target.value)} placeholder="isteğe bağlı" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mock-name">Deneme adı</Label>
            <Input id="mock-name" value={name} maxLength={120} onChange={e => setName(e.target.value)} placeholder="ör. 3D Türkiye Geneli 2" />
          </div>
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="px-3 py-2 font-medium">Ders</th>
                  <th className="px-1 py-2 text-center font-medium">D</th>
                  <th className="px-1 py-2 text-center font-medium">Y</th>
                  <th className="px-1 py-2 text-center font-medium">B</th>
                  <th className="px-3 py-2 text-right font-medium">Net</th>
                </tr>
              </thead>
              <tbody>
                {subjects.map(s => {
                  const r = row(s.key)
                  const sum = num(r.correct) + num(r.wrong) + num(r.blank)
                  const over = sum > s.questions
                  return (
                    <tr key={s.key} className="border-t">
                      <td className="px-3 py-1.5">
                        {s.label}
                        <span className="ml-1 text-xs text-muted-foreground">/{s.questions}</span>
                      </td>
                      {(['correct', 'wrong', 'blank'] as const).map(f => (
                        <td key={f} className="px-1 py-1.5">
                          <Input
                            aria-label={`${s.label} ${f === 'correct' ? 'doğru' : f === 'wrong' ? 'yanlış' : 'boş'}`}
                            inputMode="numeric"
                            className="h-8 w-14 text-center tabular-nums"
                            value={r[f]}
                            aria-invalid={over || undefined}
                            onChange={e => setCell(s.key, f, e.target.value.replace(/[^0-9]/g, '').slice(0, 2))}
                          />
                        </td>
                      ))}
                      <td className="px-3 py-1.5 text-right tabular-nums">
                        {sum === 0 ? '—' : over ? <span className="text-destructive">{s.questions}+</span> : fmt(netFor(type, num(r.correct), num(r.wrong)))}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">
            {type === 'LGS' ? '3 yanlış 1 doğruyu götürür.' : '4 yanlış 1 doğruyu götürür.'} Boş bırakılan ders kaydedilmez.
          </p>
          <div className="flex items-center justify-between border-t pt-4">
            <p className="text-sm">
              Toplam: <strong className="tabular-nums">{fmt(Math.round(total * 100) / 100)} net</strong>
            </p>
            <Button disabled={pending || !name.trim() || !date} onClick={save}>
              {pending && <Loader2 className="animate-spin" />}
              Kaydet
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
