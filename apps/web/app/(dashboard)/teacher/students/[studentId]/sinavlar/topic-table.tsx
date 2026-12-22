'use client'

import { Fragment, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatDateTr, formatPercent } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Metrics, TopicTable as Table } from '@iz/shared/exam-topic-table'

// KONU TABLOSU (Revize 3.0 · Ekran 4): önce emek, en sonda sonuç. Sütun
// sırası sabit. Sınavdan sonraki iş ayrı sütun değil, hücrenin altında
// "+N sonra". Boş hücre "—"; yorum yok.
//
// HİZA: tablo sabit düzende (table-fixed + colgroup). Konu satırı açılıp
// kapanınca ya da uzun bir ad gelince sütunlar kaymaz; sayı hücreleri tek
// satır, alt notlar kısa ve kesilmeden aynı hizada durur.

const short = (d: string) => formatDateTr(d).replace(/ \d{4}$/, '')
const pct = (r: number | null) => (r === null ? '—' : formatPercent(Math.round(r * 100)))

type Score = { got: number | null; max: number } | null

const NUM = 'px-3 py-2.5 text-right align-top tabular-nums whitespace-nowrap'

export function Note({ children }: { children: React.ReactNode }) {
  return <span className="mt-0.5 block whitespace-nowrap text-[11px] font-normal leading-4 text-muted-foreground">{children}</span>
}

function After({ n }: { n: number }) {
  return n > 0 ? <Note>+{n} sonra</Note> : null
}

function ExamCell({ exam }: { exam: Score | undefined }) {
  if (exam === undefined) return <td className={NUM} />
  if (!exam) return <td className={cn(NUM, 'text-muted-foreground')}>—</td>
  if (exam.got === null) return <td className={NUM}>? / {exam.max}</td>
  return (
    <td className={cn(NUM, 'font-medium')}>
      {formatPercent(Math.round((exam.got / exam.max) * 100))}
      <Note>
        {exam.got} / {exam.max}
      </Note>
    </td>
  )
}

export function Cells({ m, unit, exam, level }: { m: Metrics; unit: string; exam?: Score; level: 'topic' | 'section' | 'total' }) {
  const dash = <span className="text-muted-foreground">—</span>
  return (
    <>
      <td className={NUM}>{m.bookUnits || dash}</td>
      <td className={NUM}>
        {m.assigned}
        <After n={m.assignedAfter} />
      </td>
      <td className={NUM}>
        {m.assignedTimes === 0 ? (
          dash
        ) : level === 'section' ? (
          <>
            {m.assignedBatches} ödevde
            <Note>{m.assignmentDates.map(short).join(' · ')}</Note>
            {m.assignedTimes > m.assigned && <Note>tekrarlarla {m.assignedTimes} {unit}</Note>}
          </>
        ) : (
          <>
            {m.assignedTimes} {unit}
            {m.repeatedUnits > 0 && <Note>{m.repeatedUnits} {unit} tekrar</Note>}
          </>
        )}
      </td>
      <td className={NUM}>
        {m.completed}
        <After n={m.completedAfter} />
      </td>
      <td className={NUM}>{m.rate === null ? dash : pct(m.rate)}</td>
      <ExamCell exam={exam} />
    </>
  )
}

export function TopicTable({ table, examDate, overall }: { table: Table; examDate: string; overall: Score }) {
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [showAll, setShowAll] = useState(false)
  const rows = table.topics.filter(t => showAll || t.inScope)
  const hidden = table.topics.filter(t => !t.inScope).length
  const toggle = (id: string) =>
    setOpen(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  if (table.topics.length === 0) {
    return <p className="text-xs text-muted-foreground">Bu derste öğrencinin müfredat planı yok; konu tablosu müfredat konularından kurulur.</p>
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-sm font-semibold">Konu konu çalışma</h3>
        <p className="text-xs text-muted-foreground">
          Sınav: {formatDateTr(examDate)} · Kaynak: İz kayıtları · &quot;+N sonra&quot;: sınavdan sonra verilen ya da çözülen
        </p>
      </div>
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full min-w-[820px] table-fixed text-sm">
          <colgroup>
            <col />
            <col className="w-[84px]" />
            <col className="w-[104px]" />
            <col className="w-[128px]" />
            <col className="w-[112px]" />
            <col className="w-[84px]" />
            <col className="w-[84px]" />
          </colgroup>
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:font-medium [&>th]:leading-4">
              <th className="text-left">Müfredat konusu ve kitap bölümü</th>
              <th className="text-right">Kitapta</th>
              <th className="text-right">Ödev verilen</th>
              <th className="text-right">Kaç kez</th>
              <th className="text-right">Sınava kadar çözülen</th>
              <th className="text-right">Yapılma</th>
              <th className="text-right">Sınav</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t, i) => {
              const unit = t.sections[0]?.unitLabel ?? 'sayfa'
              const isOpen = open.has(t.id)
              const expandable = t.sections.length > 0
              return (
                <Fragment key={t.id}>
                  <tr className={cn('border-t', !t.inScope && 'text-muted-foreground')}>
                    <td className="px-3 py-2.5 align-top">
                      <button
                        type="button"
                        className="grid w-full grid-cols-[16px_minmax(0,1fr)] gap-x-1.5 text-left disabled:cursor-default"
                        aria-expanded={expandable ? isOpen : undefined}
                        disabled={!expandable}
                        onClick={() => toggle(t.id)}
                      >
                        <span className="pt-0.5">
                          {expandable && (isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />)}
                        </span>
                        <span className="min-w-0">
                          <span className="block font-medium leading-5">
                            {i + 1}. {t.name}
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground">
                            {[
                              t.planStart && t.planEnd ? `Plan: ${short(t.planStart)} – ${short(t.planEnd)}` : null,
                              !expandable ? 'Eşli kitap bölümü yok' : null,
                              !t.inScope ? 'Sınav kapsamı dışında' : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </span>
                      </button>
                    </td>
                    <Cells m={t} unit={unit} exam={t.exam} level="topic" />
                  </tr>
                  {isOpen &&
                    t.sections.map(s => (
                      <tr key={s.id} className="border-t border-dashed bg-muted/20 text-[13px]">
                        <td className="py-2.5 pl-[42px] pr-3 align-top">
                          <span className="block leading-5">{s.title}</span>
                          <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground">
                            {[s.bookTitle, s.pageStart !== null && s.pageEnd !== null ? `sf. ${s.pageStart}–${s.pageEnd}` : null, s.sharedWith > 0 ? 'başka konuyla ortak bölüm' : null]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </td>
                        <Cells m={s} unit={s.unitLabel} level="section" />
                      </tr>
                    ))}
                </Fragment>
              )
            })}
            <tr className="border-t bg-muted/40 font-medium">
              <td className="px-3 py-2.5 align-top">Toplam (sınav konuları)</td>
              <Cells m={table.total} unit="sayfa" exam={table.total.exam ?? overall} level="total" />
            </tr>
          </tbody>
        </table>
      </div>
      {hidden > 0 && (
        <Button size="xs" variant="ghost" onClick={() => setShowAll(v => !v)}>
          {showAll ? 'Yalnız sınav konularını göster' : `Kapsam dışındaki ${hidden} konuyu da göster`}
        </Button>
      )}
    </div>
  )
}
