import { isSectionInTarget } from '@/lib/plan-scope'
import { printedNumber, type BookMapBook, type BookMapSection, type BookMapTest } from '@/lib/book-map'
import { sectionShortLabel } from '@/lib/unit-input'
import { formatRanges, rangesFromPages } from '@/lib/page-ranges'

export interface StripSegment {
  state: BookMapTest['state']
  selected: boolean
  /** Haftalık planın sepetinde (henüz yayımlanmadı). */
  planned: boolean
  units: BookMapTest[]
  /** "114-128" */
  label: string
}

const NONE: ReadonlySet<string> = new Set()

/** Bölümün sayfaları TEK şerit: ardışık ve aynı durumdaki sayfalar bir parça. */
export function stripSegments(
  section: BookMapSection,
  trackingMode: string,
  selected: ReadonlySet<string> = NONE,
  planned: ReadonlySet<string> = NONE
): StripSegment[] {
  const out: StripSegment[] = []
  for (const unit of section.tests) {
    if (unit.state === 'no_test') continue
    const isSelected = selected.has(unit.id)
    const isPlanned = planned.has(unit.id)
    const last = out[out.length - 1]
    if (last && last.state === unit.state && last.selected === isSelected && last.planned === isPlanned) last.units.push(unit)
    else out.push({ state: unit.state, selected: isSelected, planned: isPlanned, units: [unit], label: '' })
  }
  for (const s of out) s.label = formatRanges(rangesFromPages(s.units.map(u => printedNumber(u, trackingMode))))
  return out
}

export type MapRow =
  | { kind: 'section'; section: BookMapSection }
  | { kind: 'finished'; key: string; sections: BookMapSection[]; label: string; done: number; range: string }

const isFinished = (s: BookMapSection) => s.tests.length > 0 && s.completedCount === s.tests.length

/** Yan yana biten bölümler tek satırda katlanır; tek başına biten bölüm zaten bir satırdır. */
export function mapRows(book: BookMapBook): MapRow[] {
  const rows: MapRow[] = []
  let run: BookMapSection[] = []
  const flush = () => {
    if (run.length === 1) rows.push({ kind: 'section', section: run[0] })
    else if (run.length > 1) rows.push(finishedRow(run, book.trackingMode))
    run = []
  }
  for (const section of book.sections) {
    if (isFinished(section)) run.push(section)
    else {
      flush()
      rows.push({ kind: 'section', section })
    }
  }
  flush()
  return rows
}

function finishedRow(sections: BookMapSection[], trackingMode: string): MapRow {
  const first = sections[0]
  const last = sections[sections.length - 1]
  const units = sections.flatMap(s => s.tests).map(t => printedNumber(t, trackingMode))
  const ascending = units.every((n, i) => i === 0 || n > units[i - 1])
  return {
    kind: 'finished',
    key: first.id,
    sections,
    label: `${sectionShortLabel(first.title) ?? first.title} – ${sectionShortLabel(last.title) ?? last.title}`,
    done: units.length,
    // Her konuda baştan başlayan numarada "1-5" yanıltır; yazılmaz.
    range: ascending ? `${units[0]}-${units[units.length - 1]}` : '',
  }
}

export const isOutOfPlan = (section: BookMapSection, book: BookMapBook) => !isSectionInTarget(section, book.target)
