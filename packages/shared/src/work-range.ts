// ÇALIŞMANIN ADI: "Sinir Sistemi, sayfa 4–27".
//
// 24 sayfalık ödev 24 satır değil tek cümledir (web-ux-plan C4, O2). Aralık
// hesabı page-ranges.ts'te; burada yalnız okunur metin kurulur.

import { rangesFromPages } from './page-ranges'
import { unitLabel, type UnitMode } from './unit-labels'

const MAX_RANGES = 4
const MAX_SECTIONS = 2

/** "sayfa 2–10, 14". Numara yoksa boş metin. */
export function rangeText(orderIndexes: readonly number[], mode: UnitMode): string {
  const ranges = rangesFromPages([...orderIndexes])
  if (ranges.length === 0) return ''
  const shown = ranges.slice(0, MAX_RANGES).map(r => (r.start === r.end ? `${r.start}` : `${r.start}–${r.end}`))
  return `${unitLabel(mode)} ${shown.join(', ')}${ranges.length > MAX_RANGES ? ' …' : ''}`
}

/** Bölümler ayrı yazılır: test numarası her bölümde baştan başlar. */
export function describeUnits(
  units: readonly { sectionTitle: string | null; orderIndex: number | null }[],
  mode: UnitMode
): string {
  const bySection = new Map<string, number[]>()
  for (const { sectionTitle, orderIndex } of units) {
    const nums = bySection.get(sectionTitle ?? '') ?? []
    if (orderIndex !== null) nums.push(orderIndex)
    bySection.set(sectionTitle ?? '', nums)
  }
  const sections = [...bySection].map(([title, nums]) => [title, rangeText(nums, mode)].filter(Boolean).join(', ')).filter(Boolean)
  if (sections.length === 0) return 'Çalışma'
  const rest = sections.length - MAX_SECTIONS
  return [...sections.slice(0, MAX_SECTIONS), ...(rest > 0 ? [`${rest} bölüm daha`] : [])].join(' · ')
}
