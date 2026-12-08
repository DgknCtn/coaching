'use client'

import { Fragment } from 'react'
import { formatDateTr } from '@/lib/format'
import { cn } from '@/lib/utils'
import { formatRanges } from '@iz/shared/page-ranges'
import type { CurriculumSectionRow, CurriculumTable as Table, ThemeRow } from '@iz/shared/exam-curriculum-table'

// MÜFREDAT ÇATISI ve SONUÇ TABLOSU (Müfredat Mantığı sayfasının tasarımı).
//
// ÇATI: tema bandı (resmî katman, turuncu) → her öğrenme çıktısı ve "Tema
// geneli" için bir sütun → sütunda kitap sayfa aralıkları (gri; kitabın
// kendi adıyla) → sayfa toplamı → sınav (yeşil). Bölüm içinden başka bir
// çıktıya ayrılmış aralık turuncu çerçeveli.
//
// TABLO: dört sayı — kitapta, ödev (verilen farklı birim), çözülen (sınav
// gününe kadar), sınav. SONUÇ GELDİĞİ DÜZEYDE OKUNUR: dökümü çıktılara
// bağlanmamış sınavda yalnız tema toplamı satırı görünür. Yorum yok.

type Score = { got: number | null; max: number } | null

const score = (s: Score) => (s ? `${s.got ?? '?'} / ${s.max}` : '—')

/** Sütundaki bölümler kitap kitap: "Parkur sf. 2-21". */
function bookChips(sections: CurriculumSectionRow[]) {
  const byBook = new Map<string, { ranges: { start: number; end: number }[]; units: number; label: string; flagged: boolean }>()
  for (const s of sections) {
    const b = byBook.get(s.bookTitle) ?? { ranges: [], units: 0, label: s.unitLabel, flagged: false }
    if (s.pageStart !== null && s.pageEnd !== null) b.ranges.push({ start: s.pageStart, end: s.pageEnd })
    b.units += s.bookUnits
    b.flagged ||= s.flagged
    byBook.set(s.bookTitle, b)
  }
  return [...byBook].map(([book, b]) => ({
    book,
    text: b.ranges.length ? `sf. ${formatRanges(b.ranges)}` : `${b.units} ${b.label}`,
    flagged: b.flagged,
  }))
}

function Column({
  code,
  title,
  sections,
  units,
  exam,
  general,
}: {
  code: string
  title: string | null
  sections: CurriculumSectionRow[]
  units: number
  exam: Score | undefined
  general?: boolean
}) {
  const chips = bookChips(sections)
  return (
    <div className={cn('flex min-w-[170px] flex-col border-r last:border-r-0', general && 'bg-muted/40')}>
      <div className={cn('min-h-[88px] border-b-[3px] px-3 py-2.5', general ? 'border-dashed border-primary' : 'border-primary bg-primary/10')}>
        <p className="text-xs font-semibold text-primary">{code}</p>
        <p className="mt-0.5 text-sm font-semibold leading-snug">{title ?? <span className="font-normal text-muted-foreground">Metin bekleniyor</span>}</p>
      </div>
      <div className="grid flex-1 content-start gap-1.5 px-3 py-3">
        {chips.length === 0 ? (
          <p className="text-xs text-muted-foreground">Bağlı kitap sayfası yok</p>
        ) : (
          chips.map(c => (
            <div
              key={c.book}
              className={cn('flex justify-between gap-2 rounded-md bg-muted px-2 py-1 text-[13px]', c.flagged && 'ring-2 ring-inset ring-primary')}
              title={c.flagged ? 'Bölüm içinden bu çıktıya ayrılmış sayfalar' : undefined}
            >
              <span className="truncate">{c.book}</span>
              <span className="whitespace-nowrap tabular-nums text-muted-foreground">{c.text}</span>
            </div>
          ))
        )}
      </div>
      <div className="flex justify-between border-t px-3 py-1.5 text-sm">
        <span className="text-muted-foreground">Sayfa</span>
        <b className="tabular-nums">{units}</b>
      </div>
      {exam !== undefined && (
        <div className="flex justify-between border-t bg-success-subtle px-3 py-1.5 text-sm font-semibold text-success-foreground">
          <span>Sınav</span>
          <span className="tabular-nums">{score(exam)}</span>
        </div>
      )}
    </div>
  )
}

function Roof({ t, byOutcome, total, courseName }: { t: ThemeRow; byOutcome: boolean; total: Score; courseName?: string }) {
  return (
    <div className="overflow-hidden rounded-xl border">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 bg-primary px-4 py-3 text-primary-foreground">
        <b className="text-lg tracking-tight">
          {courseName ? `${courseName} · ` : ''}
          {t.ord}. Tema: {t.name}
        </b>
        <span className="text-sm opacity-90">
          Resmî müfredat (TYMM){t.hours !== null ? ` · ${t.hours} ders saati` : ''} · {t.outcomes.length} öğrenme çıktısı
        </span>
      </div>
      <div className="overflow-x-auto">
        <div className="grid" style={{ gridTemplateColumns: `repeat(${t.outcomes.length + 1}, minmax(170px, 1fr))` }}>
          {t.outcomes.map(o => (
            <Column key={o.id} code={o.code} title={o.text} sections={o.sections} units={o.bookUnits} exam={byOutcome ? o.exam : undefined} />
          ))}
          <Column
            code="Tema geneli"
            title="Çıktıyla eşlenemeyen sayfalar: karma test, tekrar"
            sections={t.themeSections}
            units={t.general.bookUnits}
            exam={byOutcome ? null : undefined}
            general
          />
        </div>
      </div>
      <div className="flex flex-wrap justify-between gap-3 border-t px-4 py-2.5 text-sm">
        <span>
          Bu temada {t.bookTotals.length > 1 ? `${t.bookTotals.length} kitaptan` : 'kitapta'} toplam <b className="tabular-nums">{t.bookUnits}</b>{' '}
          {[...t.outcomes.flatMap(o => o.sections), ...t.themeSections][0]?.unitLabel ?? 'sayfa'}
          {t.bookTotals.length > 0 && `: ${t.bookTotals.map(b => `${b.bookTitle} ${b.units}`).join(' · ')}`}
        </span>
        <span>
          Sınav: <b className="tabular-nums">{score(total)}</b>
        </span>
      </div>
    </div>
  )
}

const NUM = 'px-3 py-2 text-right tabular-nums whitespace-nowrap'

function Row({ label, m, exam, strong }: { label: string; m: { bookUnits: number; assigned: number; completed: number }; exam: Score; strong?: boolean }) {
  return (
    <tr className={cn('border-t', strong && 'bg-muted/40 font-semibold')}>
      <td className="px-3 py-2">{label}</td>
      <td className={NUM}>{m.bookUnits}</td>
      <td className={NUM}>{m.assigned}</td>
      <td className={NUM}>{m.completed}</td>
      <td className={cn(NUM, 'border-l')}>{score(exam)}</td>
    </tr>
  )
}

export function CurriculumTable({
  table,
  examDate,
  overall,
  courseName,
}: {
  table: Table
  examDate: string
  overall: Score
  /** Resmî dersin adı: "10. Sınıf Matematik". */
  courseName?: string
}) {
  const byOutcome = table.level === 'outcome'
  const totalExam = table.total.exam ?? overall
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-sm font-semibold">Resmî müfredata göre çalışma</h3>
        <p className="text-xs text-muted-foreground">
          Sınav: {formatDateTr(examDate)} · {byOutcome ? 'Sonuç öğrenme çıktısı düzeyinde' : 'Rapor yok: sonuç tema düzeyinde'}
        </p>
      </div>

      {table.themes.map(t => (
        <Roof key={t.id} t={t} byOutcome={byOutcome} total={table.themes.length === 1 ? totalExam : t.exam} courseName={courseName} />
      ))}

      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><i className="inline-block size-3 rounded-sm bg-primary" />Resmî katman (MEB)</span>
        <span className="flex items-center gap-1.5"><i className="inline-block size-3 rounded-sm bg-muted ring-1 ring-foreground/25" />Kitap sayfa aralıkları</span>
        <span className="flex items-center gap-1.5"><i className="inline-block size-3 rounded-sm bg-success-subtle ring-1 ring-success-border" />Sınav sonucu</span>
        <span className="flex items-center gap-1.5"><i className="inline-block size-3 rounded-sm ring-2 ring-inset ring-primary" />Bölüm içinden başka çıktıya ayrılmış sayfalar</span>
      </div>

      <div className="overflow-x-auto rounded-md border">
        <table className="w-full min-w-[520px] text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:font-medium">
              <th className="text-left">{table.themes.length === 1 ? table.themes[0].name : 'Temalar'}</th>
              <th className="text-right">Kitapta</th>
              <th className="text-right">Ödev</th>
              <th className="text-right">Çözülen</th>
              <th className="border-l text-right">Sınav</th>
            </tr>
          </thead>
          <tbody>
            {table.themes.map(t => (
              <Fragment key={t.id}>
                {byOutcome &&
                  t.outcomes.map(o => <Row key={o.id} label={o.code} m={o} exam={o.exam} />)}
                {byOutcome && t.themeSections.length > 0 && <Row key={`${t.id}-g`} label="Tema geneli" m={t.general} exam={null} />}
                <Row
                  key={`${t.id}-t`}
                  label={`Tema ${t.ord} toplam`}
                  m={t}
                  exam={byOutcome ? t.exam : table.themes.length === 1 ? totalExam : null}
                  strong
                />
              </Fragment>
            ))}
            {byOutcome && table.unmatched && (
              <tr className="border-t text-muted-foreground">
                <td className="px-3 py-2">Öğrenme çıktısına bağlanmamış sorular</td>
                <td colSpan={3} />
                <td className={cn(NUM, 'border-l')}>{score(table.unmatched)}</td>
              </tr>
            )}
            {table.themes.length > 1 && <Row label="Toplam" m={table.total} exam={totalExam} strong />}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        Ödev: verilen farklı birim. Çözülen: sınav gününe kadar onaylanan.
        {byOutcome ? '' : ' Dökümü öğrenme çıktılarına bağlandığında sonuç her çıktının kendi satırında okunur.'}
      </p>
    </div>
  )
}
