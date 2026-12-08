import type { CurriculumNode } from './curriculum-catalog'
import { formatRanges, rangesFromPages } from './page-ranges'

// KİTABIN MÜFREDAT KAPSAMASI (187) — "hiçbir sayfa açıkta kalmaz".
//
// MİRAS KURALI (tek yer): bir birim (sayfa/test) kendi bölümünün
// bağını alır; bölümün bağı yoksa üst bölümünkini. İkisinde de yoksa
// eşlenmemiştir. Kapsama zorunlu değil; kitap düzenleme ekranı uyarır.

export interface CoverageSection {
  id: string
  parentId: string | null
}

export interface CoverageUnit {
  id: string
  sectionId: string
  /** Sayfa kitabında sayfa numarası; test kitabında null. */
  pageStart: number | null
}

/** Birimin bağlı olduğu düğüm (miras dahil), yoksa null. */
export function effectiveNode(
  sectionId: string,
  sections: ReadonlyMap<string, CoverageSection>,
  mappings: ReadonlyMap<string, CurriculumNode>
): CurriculumNode | null {
  const own = mappings.get(sectionId)
  if (own) return own
  const parent = sections.get(sectionId)?.parentId
  return parent ? (mappings.get(parent) ?? null) : null
}

export interface BookCoverage {
  totalUnits: number
  /** Bir öğrenme çıktısına bağlı birim. */
  outcomeUnits: number
  /** Yalnız temaya bağlı birim (karma / tekrar). */
  themeOnlyUnits: number
  unmappedUnits: number
  /** Eşlenmemiş sayfalar, "45–52, 101" biçimine hazır. Test kitabında boş. */
  unmappedPages: string
  /** 0–100, aşağı yuvarlı; birim yoksa null. */
  percent: number | null
}

export function computeBookCoverage(input: {
  sections: CoverageSection[]
  units: CoverageUnit[]
  mappings: ReadonlyMap<string, CurriculumNode>
}): BookCoverage {
  const sections = new Map(input.sections.map(s => [s.id, s]))
  let outcomeUnits = 0
  let themeOnlyUnits = 0
  const unmappedPages: number[] = []
  let unmappedUnits = 0
  for (const u of input.units) {
    const node = effectiveNode(u.sectionId, sections, input.mappings)
    if (!node) {
      unmappedUnits++
      if (u.pageStart !== null) unmappedPages.push(u.pageStart)
    } else if (node.outcomeId) outcomeUnits++
    else themeOnlyUnits++
  }
  const total = input.units.length
  return {
    totalUnits: total,
    outcomeUnits,
    themeOnlyUnits,
    unmappedUnits,
    unmappedPages: unmappedPages.length ? formatRanges(rangesFromPages(unmappedPages)) : '',
    percent: total === 0 ? null : Math.floor(((total - unmappedUnits) / total) * 100),
  }
}
