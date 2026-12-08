import type { CurriculumNode } from './curriculum-catalog'
import { parseOutcomeCode } from './curriculum-catalog'
import { coverMatch } from './text-match'

// METİN → RESMÎ MÜFREDAT ÖNERİSİ (186+). Hiçbiri kendiliğinden kaydetmez:
// öneri seçili gelir, öğretmen onaylar ya da değiştirir.

interface OutcomeLike {
  id: string
  themeId: string
  code: string
  text: string | null
}
interface ThemeLike {
  id: string
  name: string
  /** Temanın sırası (1. Tema). Varsa bölüm adındaki "T1" bununla eşlenir. */
  ord?: number
  outcomes: OutcomeLike[]
}

/**
 * Bölüm adındaki TEMA NUMARASI: yayınevleri bölümleri çoğu zaman
 * "T1 | B1· …", "Tema 3 – …" ya da "2. Tema: …" diye adlandırır. Bu, ad
 * benzerliğinden çok daha güvenilir bir ipucu.
 */
export function themeOrdinalInTitle(title: string): number | null {
  const m = /^\s*T(?:ema)?\s*\.?\s*(\d{1,2})(?!\d)/i.exec(title) ?? /(?:^|\s)(\d{1,2})\s*\.\s*Tema\b/i.exec(title)
  return m ? Number(m[1]) : null
}

export type OutcomeMatch<T> = { outcome: T; by: 'code' | 'text' }

/**
 * OYSS çıktı metni → katalog çıktısı. Önce metindeki koda bakılır
 * (MAT.10.1.2), yoksa metin benzerliğine (çıktı metninin en az yarısı).
 * Adaylar çağıranın verdiği küme (sınavın temaları) ile sınırlı.
 */
export function matchOutcome<T extends OutcomeLike>(text: string, outcomes: T[]): OutcomeMatch<T> | null {
  const code = parseOutcomeCode(text)
  if (code) {
    const byCode = outcomes.find(o => o.code === code.code)
    if (byCode) return { outcome: byCode, by: 'code' }
  }
  const withText = outcomes.filter(o => o.text)
  const hit = coverMatch(text, withText, o => o.text ?? '')
  return hit ? { outcome: hit.item, by: 'text' } : null
}

/**
 * Kitap bölümü adı → düğüm önerisi. Bölüm adı kısa ("Sinüs Teoremi"),
 * çıktı metni uzun: bu yüzden ölçü BÖLÜM adının çıktıda ne kadar geçtiği
 * (coverMatch tersine). Çıktı bulunamazsa tema adına bakılır.
 */
export function suggestNodeForSection(title: string, themes: ThemeLike[]): CurriculumNode | null {
  // 1) Adda resmî çıktı kodu varsa (MAT.10.1.2) doğrudan o çıktı.
  const code = parseOutcomeCode(title)
  if (code) {
    for (const t of themes) {
      const o = t.outcomes.find(x => x.code === code.code)
      if (o) return { themeId: t.id, outcomeId: o.id }
    }
  }
  // 2) Adda tema numarası varsa aday temalar yalnız o tema: çıktı metni
  //    tutarsa çıktı, tutmazsa temanın kendisi (karma/tekrar).
  const ord = themeOrdinalInTitle(title)
  const byOrd = ord !== null ? themes.find(t => t.ord === ord) : undefined
  if (byOrd) {
    let hit: { node: CurriculumNode; cover: number } | null = null
    for (const o of byOrd.outcomes) {
      if (!o.text) continue
      const h = coverMatch(o.text, [title], x => x)
      if (h && (!hit || h.cover > hit.cover)) hit = { node: { themeId: byOrd.id, outcomeId: o.id }, cover: h.cover }
    }
    return hit?.node ?? { themeId: byOrd.id, outcomeId: null }
  }
  let best: { node: CurriculumNode; cover: number } | null = null
  for (const t of themes) {
    for (const o of t.outcomes) {
      if (!o.text) continue
      const hit = coverMatch(o.text, [title], x => x)
      if (hit && (!best || hit.cover > best.cover)) best = { node: { themeId: t.id, outcomeId: o.id }, cover: hit.cover }
    }
  }
  if (best) return best.node
  const theme = coverMatch(title, themes, t => t.name)
  return theme ? { themeId: theme.item.id, outcomeId: null } : null
}
