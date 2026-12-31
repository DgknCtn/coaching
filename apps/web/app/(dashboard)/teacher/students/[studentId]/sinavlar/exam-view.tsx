'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatPercent } from '@/lib/format'
import { cn } from '@/lib/utils'
import { hitsText } from '@iz/shared/exam-distribution'
import { ofSuffix, paceTone, pct, resultTone, TONE_LABEL, type ExamPrep, type PrepBookLine, type PrepGroup, type Tone } from '@iz/shared/exam-prep'

// ORTA ve SAĞ SÜTUN (Revize 5.0): ortada ne çıkacak ve ne kadar çalışıldı,
// sağda seçilen konu. Yorum yok: sayılar yan yana durur. MAT kodu ekranda
// yazmaz; arka planda soru dökümünü ve MEB tablosunu konuya o bağlar.

const fmt = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })
const BAR: Record<Tone, string> = { good: 'bg-success', mid: 'bg-warning', low: 'bg-destructive' }
const TEXT: Record<Tone, string> = { good: 'text-success-foreground', mid: 'text-warning-foreground', low: 'text-destructive-foreground' }
const BANNER: Record<Tone, string> = {
  good: 'border-success-border bg-success-subtle text-success-foreground',
  mid: 'border-warning-border bg-warning-subtle text-warning-foreground',
  low: 'border-destructive-border bg-destructive-subtle text-destructive-foreground',
}
const BADGE = { good: 'success', mid: 'warning', low: 'destructive' } as const

function Bar({ percent, tone, mark, label }: { percent: number; tone: Tone | null; mark?: number; label: string }) {
  return (
    <div className="relative h-2" role="img" aria-label={label}>
      <div className="h-full overflow-hidden rounded-full bg-muted">
        <div className={cn('h-full rounded-full', tone ? BAR[tone] : 'bg-muted-foreground/40')} style={{ width: `${percent}%` }} />
      </div>
      {mark !== undefined && <span className="absolute -inset-y-1 w-0.5 bg-foreground" style={{ left: `calc(${mark}% - 1px)` }} />}
    </div>
  )
}

export interface ExamViewProps {
  prep: ExamPrep
  title: string
  dateLine: string
  hasResult: boolean
  score: { got: number; max: number } | null
  /** "Senaryo 3 · MEB, 28.12.2026" */
  sourceLine: string | null
  hasSource: boolean
  /** Sonraki yazılıda da çıkabilir: konu anahtarı → cümle. */
  nextNotes: Record<string, string>
  studentId: string
  bookLinks: { id: string; title: string }[]
  resultButton: React.ReactNode
  editButton: React.ReactNode
  notice?: React.ReactNode
  /** Soru dökümü, dosya, sınıf ortalaması. */
  resultDetail?: React.ReactNode
}

export function ExamView(p: ExamViewProps) {
  const { prep, hasResult } = p
  const [picked, setPicked] = useState<string | null>(null)
  const selected = prep.groups.find(g => g.key === picked) ?? prep.groups.find(g => !g.notTaught) ?? prep.groups[0]
  const byQuestions = prep.questions !== null
  const heading = hasResult ? 'Bu sınav nasıl geçti?' : byQuestions || p.hasSource ? 'Bu sınavda ne çıkacak?' : 'Bu sınavda ne çıkabilir?'
  return (
    <>
      <section id="yazili" aria-label="Seçili yazılı" className="min-w-0 scroll-mt-24 space-y-4 xl:row-span-2 min-[88rem]:row-span-1 rounded-xl border bg-card p-4 sm:p-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">{p.dateLine}</p>
            <h2 className="text-lg font-semibold leading-6">{p.title}</h2>
          </div>
          {p.score ? (
            <p className="tabular-nums leading-none">
              <span className="text-3xl font-semibold tracking-tight">{fmt(p.score.got)}</span>
              {p.score.max !== 100 && <span className="text-sm text-muted-foreground"> / {fmt(p.score.max)}</span>}
            </p>
          ) : p.resultButton}
        </header>
        {p.notice}

        {!hasResult && prep.overall.tone && (
          <p className={cn('rounded-lg border px-3 py-2 text-sm', BANNER[prep.overall.tone])}>
            Genel durum: <b>{formatPercent(prep.overall.percent)} tamam, {TONE_LABEL[prep.overall.tone]}.</b> Bugün beklenen {formatPercent(prep.expected)}.
          </p>
        )}

        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm">
            <b>{heading}</b>{' '}
            <span className="text-muted-foreground">
              {[byQuestions ? `${prep.questions} soru` : null, p.sourceLine ?? (byQuestions ? null : 'müfredata göre')].filter(Boolean).join(' · ')}
            </span>
          </p>
          <span className="flex gap-1">{hasResult && p.resultButton}{p.editButton}</span>
        </div>

        {hasResult && prep.worst && (
          <p className="rounded-lg bg-muted px-3 py-2 text-sm">
            En çok puan <b>{prep.worst.name}</b> konusunda gitti: {fmt(prep.worst.lost)} puan. Sınavdan önce bu konunun {formatPercent(prep.worst.percent)}{ofSuffix(prep.worst.percent)} çözülmüştü.
          </p>
        )}

        {prep.groups.length === 0 ? (
          <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
            Bu sınavın konuları seçilmemiş. Sınavı düzenleyip senaryo ya da tema seçin.
          </p>
        ) : (
          <ul className="space-y-2">
            {prep.groups.map(g => (
              <li key={g.key} className={cn('relative rounded-lg px-3 py-3 transition-colors', selected?.key === g.key ? 'bg-muted/60 ring-1 ring-inset ring-border' : 'hover:bg-muted/50', g.notTaught && !hasResult && 'text-muted-foreground')}>
                <GroupCard g={g} hasResult={hasResult} expected={prep.expected} active={selected?.key === g.key} onPick={() => setPicked(g.key)} />
              </li>
            ))}
          </ul>
        )}

        {prep.groups.length > 0 && prep.groups.every(g => g.total === 0) && <NoPages books={p.bookLinks} />}
        {prep.groups.length > 0 && <Detail prep={prep} hasResult={hasResult} books={p.bookLinks} />}
        {p.resultDetail}
        <p className="border-t pt-3 text-xs text-muted-foreground">
          {hasResult ? 'Yeşil %80 ve üstü, sarı %50–79, kırmızı %50’nin altı. ' : 'Çizgi, bugün beklenen yeri gösterir. '}
          Renk çalışmayı gösterir, not tahmini değildir. 1 çalışma = 1 test ya da 1 sayfa.
        </p>
      </section>

      <StudyPanel g={selected} hasResult={hasResult} studentId={p.studentId} note={selected ? p.nextNotes[selected.key] : undefined} />
    </>
  )
}

function Lead({ g }: { g: PrepGroup }) {
  const [big, small] =
    g.questions !== null ? [String(g.questions), 'soru'] : g.hitsTotal ? [`${g.hits}/${g.hitsTotal}`, 'senaryo'] : g.notTaught || g.hours === null ? ['—', ''] : [String(g.hours), 'ders saati']
  return (
    <span className="w-14 shrink-0 text-center leading-none">
      <span className="block text-2xl font-semibold tabular-nums">{big}</span>
      <span className="mt-1 block text-xs text-muted-foreground">{small}</span>
    </span>
  )
}

function GroupCard({ g, hasResult, expected, active, onPick }: { g: PrepGroup; hasResult: boolean; expected: number; active: boolean; onPick: () => void }) {
  const grey = g.notTaught && !hasResult
  return (
    <div className="flex gap-3">
      <Lead g={g} />
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            {/* Kartın tamamı tıklanır; erişilebilir ad yalnız konu adı. */}
            <button type="button" aria-pressed={active} onClick={onPick} className="text-left font-semibold after:absolute after:inset-0 after:rounded-lg">
              {g.name}
            </button>
            {grey ? <Badge variant="neutral">henüz işlenmedi</Badge> : !hasResult && g.tone && <Badge variant={BADGE[g.tone]}>{TONE_LABEL[g.tone]}</Badge>}
          </span>
          {!hasResult && g.total > 0 && !grey && <b className="tabular-nums">{formatPercent(g.percent)}</b>}
        </div>
        {g.hitsTotal !== null && g.questions === null && <p className="text-xs text-muted-foreground">{hitsText(g.hits ?? 0, g.hitsTotal)}</p>}
        {g.total === 0 ? (
          <p className="text-xs text-muted-foreground">Bu konuya bağlı kitap sayfası yok.</p>
        ) : hasResult ? (
          <ResultBars g={g} />
        ) : (
          <>
            <Bar percent={g.percent} tone={g.tone} mark={grey ? undefined : expected} label={`${g.name}: ${formatPercent(g.percent)} çözüldü, bugün beklenen ${formatPercent(expected)}`} />
            <p className="flex justify-between gap-2 text-xs font-medium">
              <span>Hedef kitaplarda çözülen</span>
              <span className="tabular-nums">{g.done} / {g.total} çalışma</span>
            </p>
            {g.books.map(b => (
              <p key={b.bookId} className="flex justify-between gap-2 text-xs text-muted-foreground">
                <span className="min-w-0 truncate">{b.title}</span>
                <span className="shrink-0 tabular-nums">{b.done} / {b.total} {b.unitLabel} <b className="ml-2 inline-block w-9 text-right text-foreground">{formatPercent(b.percent)}</b></span>
              </p>
            ))}
          </>
        )}
        <SideBooks g={g} />
      </div>
    </div>
  )
}

function SideBooks({ g }: { g: PrepGroup }) {
  if (g.reinforcement.length + g.extra.length === 0) return null
  const line = (b: PrepBookLine, value: string, plus = false) => (
    <p key={b.bookId} className="flex justify-between gap-2">
      <span className="min-w-0 truncate">{b.title}{b.note ? ` · ${b.note}` : ''}</span>
      <span className={cn('shrink-0 tabular-nums', plus && 'font-medium text-success-foreground')}>{value}</span>
    </p>
  )
  return (
    <div className="space-y-0.5 border-t border-dashed pt-1.5 text-xs text-muted-foreground">
      {g.reinforcement.map(b => line(b, `${b.done} / ${b.total} ${b.unitLabel}`))}
      {g.extra.map(b => line(b, `+${b.done} ${b.unitLabel}`, true))}
    </div>
  )
}

function ResultBars({ g }: { g: PrepGroup }) {
  const bar = (label: string, done: number, total: number) => {
    const percent = pct(done, total)
    const tone = resultTone(percent)
    return (
      <div key={label} className="grid grid-cols-[minmax(0,9rem)_minmax(3rem,1fr)_6.5rem] items-center gap-2 text-xs">
        <span>{label}</span>
        <Bar percent={percent} tone={tone} label={`${label}: ${formatPercent(percent)}`} />
        <span className="text-right tabular-nums"><b className={TEXT[tone]}>{formatPercent(percent)}</b> · {fmt(done)} / {fmt(total)}</span>
      </div>
    )
  }
  return (
    <div className="space-y-1.5">
      <p className="text-xs text-muted-foreground">
        Kapsam {g.total} çalışma · ödev verilen <b className="text-foreground">{g.assigned}</b>, {formatPercent(pct(g.assigned, g.total))}
      </p>
      {g.assigned > 0 && bar('Verilen ödevden yapılan', g.assignedDone, g.assigned)}
      {bar('Sınavdan önce çözülen', g.done, g.total)}
      {g.score && g.score.got !== null && bar('Sınavda alınan puan', g.score.got, g.score.max)}
    </div>
  )
}

function NoPages({ books }: { books: ExamViewProps['bookLinks'] }) {
  return (
    <div className="rounded-lg border border-warning-border bg-warning-subtle px-4 py-3 text-sm text-warning-foreground">
      <p className="font-medium">Öğrencinin kitaplarında bu konulara bağlı sayfa yok.</p>
      <p className="mt-1">Kitabın Düzenle › Eşleme adımında bölümleri konulara ya da öğrenme çıktılarına bağlayın; biri yeterli.</p>
      <BookButtons books={books} />
    </div>
  )
}

function BookButtons({ books }: { books: ExamViewProps['bookLinks'] }) {
  if (books.length === 0) return <p className="mt-2 text-xs">Öğrenciye henüz kitap atanmamış.</p>
  return (
    <p className="mt-2 flex flex-wrap gap-2">
      {books.map(b => (
        <Link key={b.id} href={`/teacher/books/${b.id}/edit?adim=esleme#resmi`} className="rounded-md border bg-card px-2 py-1 text-xs font-medium text-foreground hover:bg-muted">
          {b.title}
        </Link>
      ))}
    </p>
  )
}

const NUM = 'px-2 py-1.5 text-right tabular-nums whitespace-nowrap'

function Detail({ prep, hasResult, books }: { prep: ExamPrep; hasResult: boolean; books: ExamViewProps['bookLinks'] }) {
  const [linking, setLinking] = useState<string | null>(null)
  const score = (s: PrepGroup['score']) => (s ? `${s.got === null ? '?' : fmt(s.got)} / ${fmt(s.max)}` : '–')
  const tone = (percent: number, g: PrepGroup): Tone | null =>
    g.notTaught && !hasResult ? null : hasResult ? resultTone(percent) : paceTone(percent, prep.expected)
  const cols = hasResult ? 6 : 5
  return (
    <details className="group border-t pt-3">
      <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium [&::-webkit-details-marker]:hidden">
        Ayrıntı: alt konular ve kitap sayfaları
        <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[440px] text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="[&>th]:px-2 [&>th]:py-1.5 [&>th]:font-medium">
              <th className="text-left">Konu</th>
              <th className="text-right">Soru</th>
              <th className="text-right">Ödevde</th>
              <th className="text-right">Çözülen</th>
              <th className="text-right">Yüzde</th>
              {hasResult && <th className="text-right">Puan</th>}
            </tr>
          </thead>
          {prep.groups.map(g => {
            const gt = g.total ? tone(g.percent, g) : null
            return (
              <tbody key={g.key}>
                <tr className="border-t bg-muted/40 font-semibold">
                  <td className="px-2 py-1.5">{g.name}</td>
                  <td className={NUM}>{g.questions ?? '–'}</td>
                  <td className={NUM}>{g.open || '–'}</td>
                  <td className={NUM}>{g.total ? `${g.done} / ${g.total}` : '–'}</td>
                  <td className={cn(NUM, gt && TEXT[gt])}>{g.total ? formatPercent(g.percent) : '–'}</td>
                  {hasResult && <td className={NUM}>{score(g.score)}</td>}
                </tr>
                {g.subs.map(s => {
                  const missing = s.total === 0
                  const st = tone(s.percent, g)
                  return [
                    <tr key={s.key} className={cn('border-t', missing && 'bg-muted/30 text-muted-foreground')}>
                      <td className="px-2 py-1.5">
                        <span className="line-clamp-2" title={s.label}>{s.label}</span>
                        <span className="block text-xs text-muted-foreground">{missing ? 'bağlı kitap sayfası yok' : s.sources.join(' · ')}</span>
                        {s.hits !== null && g.hitsTotal !== null && <span className="block text-xs text-muted-foreground">{hitsText(s.hits, g.hitsTotal)}</span>}
                      </td>
                      <td className={NUM}>{s.questions ?? '–'}</td>
                      <td className={NUM}>{s.open || '–'}</td>
                      {missing ? (
                        <td colSpan={2} className="px-2 py-1.5 text-right">
                          <button type="button" aria-expanded={linking === s.key} onClick={() => setLinking(linking === s.key ? null : s.key)} className="text-xs font-semibold text-foreground underline underline-offset-2">kitap bağla</button>
                        </td>
                      ) : (
                        <>
                          <td className={NUM}>{s.done} / {s.total}</td>
                          <td className={cn(NUM, 'font-medium', st && TEXT[st])}>{formatPercent(s.percent)}</td>
                        </>
                      )}
                      {hasResult && <td className={NUM}>{score(s.score)}</td>}
                    </tr>,
                    linking === s.key && missing ? (
                      <tr key={`${s.key}-k`}><td colSpan={cols} className="px-2 pb-2 text-xs text-muted-foreground">Hangi kitabın eşlemesi açılsın?<BookButtons books={books} /></td></tr>
                    ) : null,
                  ]
                })}
              </tbody>
            )
          })}
          {hasResult && prep.unmatched && (
            <tbody><tr className="border-t text-muted-foreground"><td className="px-2 py-1.5" colSpan={5}>Konuya bağlanmamış sorular</td><td className={NUM}>{score(prep.unmatched)}</td></tr></tbody>
          )}
        </table>
      </div>
    </details>
  )
}

function StudyPanel({ g, hasResult, studentId, note }: { g: PrepGroup | undefined; hasResult: boolean; studentId: string; note?: string }) {
  if (!g) return <aside aria-label="Seçilen konu" className="hidden" />
  const books = g.study.map(b => ({ ...b, parts: hasResult ? b.parts.filter(p => p.done < p.total) : b.parts }))
  const left = g.study.reduce((s, b) => s + b.total - b.done, 0)
  const next = g.study.find(b => b.done < b.total) ?? g.study[0]
  return (
    <aside aria-label="Seçilen konu" className="min-w-0 space-y-4 self-start rounded-xl border bg-card p-4">
      <header>
        <h2 className="font-semibold">{hasResult ? 'Şimdi ne yapacak?' : 'Nereden çalışacak?'}</h2>
        <p className="text-xs text-muted-foreground">{g.name}{g.study.length > 0 && ` · kalan ${left} çalışma`}</p>
      </header>
      {/* Video, özet ve tekrar (topic_study_logs, 207) ileride buraya gelecek. */}
      {books.length === 0 ? (
        <p className="text-sm text-muted-foreground">Bu konuya bağlı hedef kitap yok.</p>
      ) : (
        books.map(b => (
          <section key={b.bookId} aria-label={b.title}>
            <p className="flex justify-between gap-2 border-b pb-1.5 text-sm font-semibold">
              <span className="min-w-0 truncate" title={b.title}>{b.title}</span>
              <span className="tabular-nums">{formatPercent(pct(b.done, b.total))}</span>
            </p>
            <ul className="divide-y text-xs">
              {b.parts.map(x => (
                <li key={x.id} className="flex justify-between gap-2 py-1.5">
                  <span className="min-w-0">{x.title}</span>
                  {x.done >= x.total ? <span className="font-medium text-success-foreground">bitti</span> : <span className="shrink-0 tabular-nums text-muted-foreground">{x.done} / {x.total} {b.unitLabel}</span>}
                </li>
              ))}
              {b.parts.length === 0 && <li className="py-1.5 font-medium text-success-foreground">bitti</li>}
            </ul>
          </section>
        ))
      )}
      {next && <Button className="w-full" render={<Link href={`/teacher/students/${studentId}/homework/new?book=${next.bookId}`} />}>Bu konudan ödev ver</Button>}
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </aside>
  )
}
