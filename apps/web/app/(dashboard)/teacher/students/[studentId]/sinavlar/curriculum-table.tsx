'use client'

import { Fragment, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { formatDateTr } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { CurriculumSectionRow, CurriculumTable as Table } from '@iz/shared/exam-curriculum-table'
import { Cells } from './topic-table'

// MÜFREDAT SONUÇ TABLOSU (188): tema → öğrenme çıktısı → kitap bölümü.
// Sonuç geldiği düzeyde okunur: OYSS dökümü çıktılara bağlıysa puan her
// çıktının satırında; değilse yalnız toplamda (tema düzeyi). Sütunlar ve
// sayım kuralları konu tablosuyla aynı; yorum yok.

type Score = { got: number | null; max: number } | null

function SectionRows({ rows, indent }: { rows: CurriculumSectionRow[]; indent: string }) {
  return (
    <>
      {rows.map(s => (
        <tr key={s.id} className="border-t border-dashed bg-muted/20 text-[13px]">
          <td className={cn('py-2.5 pr-3 align-top', indent)}>
            <span className="block leading-5">{s.title}</span>
            <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground">
              {[s.bookTitle, s.pageStart !== null && s.pageEnd !== null ? `sf. ${s.pageStart}–${s.pageEnd}` : null].filter(Boolean).join(' · ')}
            </span>
          </td>
          <Cells m={s} unit={s.unitLabel} level="section" />
        </tr>
      ))}
    </>
  )
}

export function CurriculumTable({ table, examDate, overall }: { table: Table; examDate: string; overall: Score }) {
  const [open, setOpen] = useState<Set<string>>(new Set())
  const toggle = (id: string) =>
    setOpen(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const byOutcome = table.level === 'outcome'

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          Resmî müfredata göre çalışma
          <Badge variant={byOutcome ? 'info' : 'neutral'}>{byOutcome ? 'Öğrenme çıktısı düzeyi' : 'Tema düzeyi · döküm yok'}</Badge>
        </h3>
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
              <th className="text-left">Tema, öğrenme çıktısı ve kitap bölümü</th>
              <th className="text-right">Kitapta</th>
              <th className="text-right">Ödev verilen</th>
              <th className="text-right">Kaç kez</th>
              <th className="text-right">Sınava kadar çözülen</th>
              <th className="text-right">Yapılma</th>
              <th className="text-right">Sınav</th>
            </tr>
          </thead>
          <tbody>
            {table.themes.map(t => {
              const unit = t.themeSections[0]?.unitLabel ?? t.outcomes.find(o => o.sections.length)?.sections[0]?.unitLabel ?? 'sayfa'
              return (
                <Fragment key={t.id}>
                  <tr className="border-t bg-muted/10">
                    <td className="px-3 py-2.5 align-top">
                      <span className="block font-semibold leading-5">
                        {t.ord}. Tema: {t.name}
                      </span>
                      {t.hours !== null && <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground">{t.hours} ders saati</span>}
                    </td>
                    <Cells m={t} unit={unit} exam={byOutcome ? t.exam : undefined} level="topic" />
                  </tr>
                  {t.outcomes.map(o => {
                    const isOpen = open.has(o.id)
                    const expandable = o.sections.length > 0
                    return (
                      <Fragment key={o.id}>
                        <tr className="border-t">
                          <td className="py-2.5 pl-6 pr-3 align-top">
                            <button
                              type="button"
                              className="grid w-full grid-cols-[16px_minmax(0,1fr)] gap-x-1.5 text-left disabled:cursor-default"
                              aria-expanded={expandable ? isOpen : undefined}
                              disabled={!expandable}
                              onClick={() => toggle(o.id)}
                            >
                              <span className="pt-0.5">
                                {expandable && (isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />)}
                              </span>
                              <span className="min-w-0">
                                <span className="block font-mono text-xs leading-5">{o.code}</span>
                                <span className="block leading-5">{o.text ?? <span className="text-muted-foreground">Metin bekleniyor</span>}</span>
                                {!expandable && <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground">Bağlı kitap sayfası yok</span>}
                              </span>
                            </button>
                          </td>
                          <Cells m={o} unit={unit} exam={byOutcome ? o.exam : undefined} level="topic" />
                        </tr>
                        {isOpen && <SectionRows rows={o.sections} indent="pl-[58px]" />}
                      </Fragment>
                    )
                  })}
                  {t.themeSections.length > 0 && (
                    <>
                      <tr className="border-t">
                        <td colSpan={7} className="py-2 pl-6 pr-3 text-[11px] text-muted-foreground">
                          Temaya bağlı, öğrenme çıktısına bağlanmamış sayfalar (karma / tekrar)
                        </td>
                      </tr>
                      <SectionRows rows={t.themeSections} indent="pl-[42px]" />
                    </>
                  )}
                </Fragment>
              )
            })}
            {table.unmatched && (
              <tr className="border-t text-muted-foreground">
                <td className="px-3 py-2.5 align-top">Öğrenme çıktısına bağlanmamış sorular</td>
                <td colSpan={5} />
                <td className="px-3 py-2.5 text-right align-top tabular-nums">
                  {table.unmatched.got ?? '?'} / {table.unmatched.max}
                </td>
              </tr>
            )}
            <tr className="border-t bg-muted/40 font-medium">
              <td className="px-3 py-2.5 align-top">Toplam (sınav temaları)</td>
              <Cells m={table.total} unit="sayfa" exam={table.total.exam ?? overall} level="total" />
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}
