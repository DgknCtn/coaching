'use client'

import { Fragment, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatDateTr } from '@/lib/format'
import type { Metrics, TopicTable as Table } from '@iz/shared/exam-topic-table'

// KONU TABLOSU (Revize 3.0 · Ekran 4): önce emek, en sonda sonuç. Sütun
// sırası sabit. Sınavdan sonraki iş ayrı sütun değil, hücrenin altında
// "+N". Boş hücre "—"; yorum yok.

const short = (d: string) => formatDateTr(d).replace(/ \d{4}$/, '')
const pct = (r: number | null) => (r === null ? '—' : `%${Math.round(r * 100)}`)

function Sub({ children }: { children: React.ReactNode }) {
  return <span className="block text-[11px] font-normal text-muted-foreground">{children}</span>
}

function Cells({ m, unit, exam, isTopic }: { m: Metrics; unit: string; exam?: { got: number | null; max: number } | null; isTopic?: boolean }) {
  return (
    <>
      <td className="px-2 py-2 text-right tabular-nums">{m.bookUnits || '—'}</td>
      <td className="px-2 py-2 text-right tabular-nums">
        {m.assigned}
        {m.assignedAfter > 0 && <Sub>+{m.assignedAfter} sınavdan sonra</Sub>}
      </td>
      <td className="px-2 py-2 text-right tabular-nums">
        {m.assignedTimes === 0 ? (
          '—'
        ) : isTopic ? (
          <>
            {m.assignedTimes} {unit}
            {m.repeatedUnits > 0 && <Sub>{m.repeatedUnits} {unit} tekrar</Sub>}
          </>
        ) : (
          <>
            {m.assignmentDates.length} ödevde
            <Sub>{m.assignmentDates.map(short).join(' · ')}</Sub>
            {m.assignedTimes > m.assigned && <Sub>tekrarlarla {m.assignedTimes} {unit}</Sub>}
          </>
        )}
      </td>
      <td className="px-2 py-2 text-right tabular-nums">
        {m.completed}
        {m.completedAfter > 0 && <Sub>+{m.completedAfter} sınavdan sonra çözüldü</Sub>}
      </td>
      <td className="px-2 py-2 text-right tabular-nums">{pct(m.rate)}</td>
      <td className="px-2 py-2 text-right tabular-nums font-medium">
        {exam === undefined ? '' : !exam ? '—' : exam.got === null ? `? / ${exam.max}` : (
          <>
            %{Math.round((exam.got / exam.max) * 100)}
            <Sub>
              {exam.got}/{exam.max}
            </Sub>
          </>
        )}
      </td>
    </>
  )
}

export function TopicTable({ table, examDate }: { table: Table; examDate: string }) {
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
      <p className="text-xs text-muted-foreground">
        Müfredat konu konu · Sınav: {formatDateTr(examDate)} · Kaynak: İz kayıtları. Sınavdan sonra verilen ve çözülenler &quot;+&quot; ile ayrı gösterilir.
      </p>
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className="px-2 py-2 text-left font-medium">Müfredat konusu ve kitap bölümü</th>
              <th className="px-2 py-2 text-right font-medium">Kitapta</th>
              <th className="px-2 py-2 text-right font-medium">Ödev verilen</th>
              <th className="px-2 py-2 text-right font-medium">Kaç kez</th>
              <th className="px-2 py-2 text-right font-medium">Sınava kadar çözülen</th>
              <th className="px-2 py-2 text-right font-medium">Yapılma</th>
              <th className="px-2 py-2 text-right font-medium">Sınav</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t, i) => {
              const unit = t.sections[0]?.unitLabel ?? 'sayfa'
              const isOpen = open.has(t.id)
              return (
                <Fragment key={t.id}>
                  <tr className="border-t align-top">
                    <td className="px-2 py-2">
                      <button
                        type="button"
                        className="flex items-start gap-1 text-left font-medium disabled:cursor-default"
                        aria-expanded={isOpen}
                        disabled={t.sections.length === 0}
                        onClick={() => toggle(t.id)}
                      >
                        {t.sections.length > 0 ? (
                          isOpen ? <ChevronDown className="mt-0.5 size-4 shrink-0" /> : <ChevronRight className="mt-0.5 size-4 shrink-0" />
                        ) : (
                          <span className="size-4 shrink-0" />
                        )}
                        <span>
                          {i + 1}. {t.name}
                          {t.planStart && t.planEnd && <Sub>Plan: {short(t.planStart)} – {short(t.planEnd)}</Sub>}
                          {t.sections.length === 0 && <Sub>Eşli kitap bölümü yok</Sub>}
                          {!t.inScope && <Sub>Sınav kapsamı dışında</Sub>}
                        </span>
                      </button>
                    </td>
                    <Cells m={t} unit={unit} exam={t.exam} isTopic />
                  </tr>
                  {isOpen &&
                    t.sections.map(s => (
                      <tr key={s.id} className="border-t bg-muted/20 align-top text-[13px]">
                        <td className="py-2 pl-9 pr-2">
                          <span className="text-muted-foreground">{s.bookTitle}</span> {s.title}
                          {s.pageStart !== null && s.pageEnd !== null && <Sub>sf. {s.pageStart}–{s.pageEnd}</Sub>}
                          {s.sharedWith > 0 && <Sub>Başka konuyla ortak bölüm: sayfaları orada da görünür</Sub>}
                        </td>
                        <Cells m={s} unit={s.unitLabel} />
                      </tr>
                    ))}
                </Fragment>
              )
            })}
            <tr className="border-t bg-muted/40 font-medium">
              <td className="px-2 py-2">Toplam (sınav konuları)</td>
              <Cells m={table.total} unit="sayfa" exam={table.total.exam} isTopic />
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
