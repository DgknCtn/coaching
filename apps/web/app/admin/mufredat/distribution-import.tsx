'use client'

import { useMemo, useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { parseDistributionPaste, totalQuestions } from '@iz/shared/exam-distribution'
import { schoolYearOf } from '@iz/shared/exam-slots'
import { todayDateString } from '@iz/shared/homework-status'
import { importExamDistributionsAction } from './actions'

// MEB KONU–SORU DAĞILIM TABLOLARI (207): Excel'den yapıştırılır, önizlenir,
// gerekçeyle kaydedilir. Okunamayan satır varken kayıt açılmaz: eksik
// tablo sessizce yayınlanmaz.

export function DistributionImport({ current, available, knownCodes }: {
  current: { id: string; name: string; questions: number; source: string }[]
  available: boolean
  knownCodes: string[]
}) {
  const [text, setText] = useState('')
  const [year, setYear] = useState(schoolYearOf(todayDateString()))
  const [subject, setSubject] = useState('Matematik')
  const [source, setSource] = useState('MEB')
  const [sourceDate, setSourceDate] = useState('')
  const [reason, setReason] = useState('')
  const [pending, start] = useTransition()
  const result = useMemo(
    () => (text.trim() ? parseDistributionPaste(text, { schoolYear: year, subject, source, sourceDate }) : null),
    [text, year, subject, source, sourceDate]
  )
  const known = useMemo(() => new Set(knownCodes), [knownCodes])
  const unknown = result ? [...new Set(result.items.flatMap(i => i.rows.map(r => r.code)).filter((c): c is string => !!c && !known.has(c)))] : []
  const uncoded = result ? result.items.reduce((s, i) => s + i.rows.filter(r => !r.code).length, 0) : 0

  if (!available) {
    return <p className="rounded-lg border bg-card p-5 text-sm text-muted-foreground">Sınav konu dağılımları için 207 numaralı güncelleme gerekiyor.</p>
  }
  return (
    <section className="space-y-4 rounded-lg border bg-card p-5" aria-label="Sınav konu dağılımları">
      <div>
        <h2 className="font-semibold">Sınav konu dağılımları</h2>
        <p className="text-sm text-muted-foreground">
          Excel&apos;de başlık satırıyla birlikte seçip yapıştırın. Sütunlar: Sınıf, Dönem, Yazılı, Senaryo, Kod, Konu, Soru sayısı, Tarih. Senaryolar ayrı sütunlarda da olabilir (Senaryo 1, Senaryo 2…). Aynı yazılının eski tablosu arşive alınır; kayıtlı sınavlar değişmez.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="space-y-1.5"><Label htmlFor="d-year">Eğitim yılı</Label><Input id="d-year" value={year} onChange={e => setYear(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="d-subject">Ders</Label><Input id="d-subject" value={subject} onChange={e => setSubject(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="d-source">Kaynak</Label><Input id="d-source" value={source} onChange={e => setSource(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="d-date">Kaynak tarihi</Label><Input id="d-date" type="date" value={sourceDate} onChange={e => setSourceDate(e.target.value)} /></div>
      </div>
      <Textarea aria-label="Dağılım tablosu" rows={6} value={text} onChange={e => setText(e.target.value)} className="font-mono text-xs" placeholder={'Sınıf\tDönem\tYazılı\tSenaryo\tKod\tKonu\tSoru sayısı\tTarih'} />
      {result && (
        <div className="space-y-2 text-sm">
          <p><b>{result.items.length} dağılım, {result.rowCount} satır</b> okundu.</p>
          {result.errors.length > 0 && (
            <ul className="max-h-40 overflow-y-auto rounded-md border border-destructive-border bg-destructive-subtle px-3 py-2 text-xs text-destructive-foreground">
              {result.errors.map((e, i) => <li key={i}>{e.line}. satır: {e.error}</li>)}
            </ul>
          )}
          {unknown.length > 0 && <p className="text-xs text-destructive-foreground">Katalogda olmayan kodlar: {unknown.join(', ')}. Önce müfredatı düzeltin ya da kodu kontrol edin.</p>}
          {uncoded > 0 && <p className="text-xs text-warning-foreground">{uncoded} satırda kod yok; bu konular kitap sayfalarına bağlanmaz.</p>}
          <ul className="max-h-60 divide-y overflow-y-auto rounded-md border">
            {result.items.map(i => (
              <li key={i.name} className="flex justify-between gap-3 px-3 py-1.5"><span>{i.name}</span><span className="tabular-nums text-muted-foreground">{i.rows.length} konu · {totalQuestions(i.rows)} soru</span></li>
            ))}
          </ul>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-60 flex-1 space-y-1.5"><Label htmlFor="d-reason">Gerekçe</Label><Input id="d-reason" value={reason} onChange={e => setReason(e.target.value)} placeholder="En az 10 karakter" /></div>
            <Button
              disabled={pending || result.items.length === 0 || result.errors.length > 0 || unknown.length > 0 || !sourceDate || reason.trim().length < 10}
              onClick={() => start(async () => {
                const r = await importExamDistributionsAction(result.items, reason)
                if (r.error) return void toast.error(r.error)
                toast.success(`${r.count} dağılım kaydedildi.`)
                setText('')
                setReason('')
              })}
            >
              {pending && <Loader2 className="animate-spin" />} Dağılımları kaydet
            </Button>
          </div>
          {!sourceDate && <p className="text-xs text-muted-foreground">Kaynak tarihini girin; dağılımın yanında yazar.</p>}
        </div>
      )}
      {current.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm">Yayındaki dağılımlar · {current.length}</summary>
          <ul className="mt-2 divide-y text-sm">
            {current.map(d => <li key={d.id} className="flex justify-between gap-3 py-1.5"><span>{d.name}</span><span className="text-muted-foreground">{d.questions} soru · {d.source}</span></li>)}
          </ul>
        </details>
      )}
    </section>
  )
}
