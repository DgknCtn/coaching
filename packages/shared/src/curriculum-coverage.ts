import type { CurriculumNode } from './curriculum-catalog'
import { countPages, formatRanges, rangesFromPages, subtractRanges, unionRanges, type PageRange } from './page-ranges'

// KİTABIN MÜFREDAT KAPSAMASI (187) — "hiçbir sayfa açıkta kalmaz".
//
// BAĞ KURALI (tek yer, nodeForUnit):
//   1. Sayfa, kitabın bir SAYFA ARALIĞI bağına (190) düşüyorsa o geçerli.
//   2. Değilse kendi bölümünün bağı (187); o da yoksa üst bölümünki.
//   3. Hiçbirinde yoksa eşlenmemiştir.
// Kapsama zorunlu değil; kitap düzenleme ekranı uyarır.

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

/** Kitap düzeyinde sayfa aralığı bağı (190). */
export interface PageRangeNode {
  start: number
  end: number
  node: CurriculumNode
}

/** Birimin bağı: önce sayfa aralığı, sonra bölüm (miras dahil). */
export function nodeForUnit(
  unit: { sectionId: string; pageStart: number | null },
  sections: ReadonlyMap<string, CoverageSection>,
  mappings: ReadonlyMap<string, CurriculumNode>,
  ranges: readonly PageRangeNode[] = []
): CurriculumNode | null {
  if (unit.pageStart !== null) {
    const hit = ranges.find(r => unit.pageStart! >= r.start && unit.pageStart! <= r.end)
    if (hit) return hit.node
  }
  return effectiveNode(unit.sectionId, sections, mappings)
}

/**
 * KİTAP GİRİŞİ (belgedeki iki soru): tema kapsamı ve çıktı aralıkları →
 * kaydedilecek satırlar. Çıktı aralıkları kapsam içinde ve birbirinden
 * ayrık olmalı; kapsamda kalan sayfalar "tema geneli" (outcomeId null).
 */
export function buildPageMapping(
  scope: PageRange[],
  outcomes: { outcomeId: string; ranges: PageRange[] }[]
): { rows: { start: number; end: number; outcomeId: string | null }[] } | { error: string } {
  const sc = unionRanges(scope)
  if (sc.length === 0) return { error: 'Önce temanın kapsadığı sayfaları girin.' }
  const rows: { start: number; end: number; outcomeId: string | null }[] = []
  const taken: PageRange[] = []
  for (const o of outcomes) {
    const rs = unionRanges(o.ranges)
    if (rs.length === 0) continue
    if (subtractRanges(rs, sc).length > 0) {
      return { error: `Tema kapsamı dışında sayfa var: sf. ${formatRanges(subtractRanges(rs, sc))}` }
    }
    const overlap = countPages([...taken, ...rs]) < countPages(taken) + countPages(rs)
    if (overlap) return { error: 'Aynı sayfa iki öğrenme çıktısına bağlanamaz.' }
    taken.push(...rs)
    for (const r of rs) rows.push({ start: r.start, end: r.end, outcomeId: o.outcomeId })
  }
  for (const r of subtractRanges(sc, taken)) rows.push({ start: r.start, end: r.end, outcomeId: null })
  rows.sort((a, b) => a.start - b.start)
  return { rows }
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
  ranges?: readonly PageRangeNode[]
}): BookCoverage {
  const sections = new Map(input.sections.map(s => [s.id, s]))
  let outcomeUnits = 0
  let themeOnlyUnits = 0
  const unmappedPages: number[] = []
  let unmappedUnits = 0
  for (const u of input.units) {
    const node = nodeForUnit(u, sections, input.mappings, input.ranges)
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
