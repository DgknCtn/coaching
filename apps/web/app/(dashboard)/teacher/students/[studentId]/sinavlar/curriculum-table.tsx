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

function Roof({ t, byOutcome, total, courseName }: { t: ThemeRow; byOutcome: boolean; total: Score; courseName?: string }) {
  // Her çıktı bir sütun, sonda "Tema geneli" (çıktıya bağlanmamış sayfalar).
  const cols = [
    ...t.outcomes.map(o => ({ code: o.code, title: o.text, sections: o.sections, units: o.bookUnits, exam: o.exam as Score | undefined, general: false })),
    { code: 'Tema geneli', title: 'Çıktıyla eşlenemeyen sayfalar: karma test, tekrar', sections: t.themeSections, units: t.general.bookUnits, exam: null as Score | undefined, general: true },
  ]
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
      {/* SATIR SATIR ÇİZİLİR: sütunlar ayrı ayrı çizildiğinde uzun çıktı
          metni olan sütunun kitap ve sayfa satırları aşağı kayıyor, kitap
          etiketleri komşu sütuna taşıyordu. Tek grid'de her satır bütün
          sütunlarda aynı yükseklikte; etiketler hücreye sığar. */}
      <div className="overflow-x-auto">
        <div className="grid" style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(170px, 1fr))` }}>
          {cols.map((c, i) => (
            <div
              key={`h${i}`}
              className={cn('border-r border-b-[3px] px-3 py-2.5 last:border-r-0', c.general ? 'border-b-primary border-dashed bg-muted/40' : 'border-b-primary bg-primary/10')}
              style={i === cols.length - 1 ? { borderRightWidth: 0 } : undefined}
            >
              <p className="text-xs font-semibold text-primary">{c.code}</p>
              <p className="mt-0.5 line-clamp-4 text-sm font-semibold leading-snug" title={c.title ?? undefined}>
                {c.title ?? <span className="font-normal text-muted-foreground">Metin bekleniyor</span>}
              </p>
            </div>
          ))}
          {cols.map((c, i) => {
            const chips = bookChips(c.sections)
            return (
              <div key={`b${i}`} className={cn('grid content-start gap-1.5 border-r px-3 py-3', c.general && 'bg-muted/40')} style={i === cols.length - 1 ? { borderRightWidth: 0 } : undefined}>
                {chips.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Bağlı kitap sayfası yok</p>
                ) : (
                  chips.map(ch => (
                    <div
                      key={ch.book}
                      className={cn('min-w-0 rounded-md bg-muted px-2 py-1 text-xs', ch.flagged && 'ring-2 ring-inset ring-primary')}
                      title={`${ch.book} · ${ch.text}${ch.flagged ? ' · bölüm içinden bu çıktıya ayrılmış sayfalar' : ''}`}
                    >
                      <p className="truncate font-medium">{ch.book}</p>
                      <p className="truncate tabular-nums text-muted-foreground">{ch.text}</p>
                    </div>
                  ))
                )}
              </div>
            )
          })}
          {cols.map((c, i) => (
            <div key={`s${i}`} className={cn('flex justify-between border-t border-r px-3 py-1.5 text-sm', c.general && 'bg-muted/40')} style={i === cols.length - 1 ? { borderRightWidth: 0 } : undefined}>
              <span className="text-muted-foreground">Sayfa</span>
              <b className="tabular-nums">{c.units}</b>
            </div>
          ))}
          {byOutcome &&
            cols.map((c, i) => (
              <div
                key={`e${i}`}
                className="flex justify-between border-t border-r bg-success-subtle px-3 py-1.5 text-sm font-semibold text-success-foreground"
                style={i === cols.length - 1 ? { borderRightWidth: 0 } : undefined}
              >
                <span>Sınav</span>
                <span className="tabular-nums">{score(c.exam ?? null)}</span>
              </div>
            ))}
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
