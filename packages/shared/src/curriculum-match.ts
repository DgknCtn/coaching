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
  outcomes: OutcomeLike[]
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
