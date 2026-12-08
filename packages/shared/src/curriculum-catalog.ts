// RESMÎ MÜFREDAT KATALOĞU (186) — tipler ve kod kuralı. Ders → tema →
// öğrenme çıktısı. Saf; web ve mobilde çalışır.

export interface CurriculumOutcome {
  id: string
  themeId: string
  code: string
  ord: number
  /** Yönetici doldurana kadar boş olabilir. */
  text: string | null
  processItems: { key: string; text: string }[]
  active: boolean
}

export interface CurriculumTheme {
  id: string
  courseId: string
  ord: number
  name: string
  hours: number | null
  active: boolean
  outcomes: CurriculumOutcome[]
}

export interface CurriculumCourse {
  id: string
  levelExam: string
  subject: string
  codePrefix: string
  grade: number
  name: string
  active: boolean
  themes: CurriculumTheme[]
}

/** Bir kitap bölümünün ya da konunun bağlandığı yer: tema, isteğe bağlı çıktı. */
export interface CurriculumNode {
  themeId: string
  outcomeId: string | null
}

/** MAT.10.1.2 — ön ek · sınıf · tema · çıktı. */
export const OUTCOME_CODE_RE = /\b([A-ZÇĞİÖŞÜ]{2,5})\.(\d{1,2})\.(\d{1,2})\.(\d{1,2})\b/

export interface ParsedOutcomeCode {
  code: string
  prefix: string
  grade: number
  themeOrd: number
  outcomeOrd: number
}

/** Metnin içindeki ilk çıktı kodu (OYSS çıktı metni de kod taşıyabilir). */
export function parseOutcomeCode(text: string | null | undefined): ParsedOutcomeCode | null {
  const m = OUTCOME_CODE_RE.exec(text ?? '')
  if (!m) return null
  return {
    code: m[0],
    prefix: m[1],
    grade: Number(m[2]),
    themeOrd: Number(m[3]),
    outcomeOrd: Number(m[4]),
  }
}

/** "1. Tema: Geometrik Şekiller" */
export function themeLabel(theme: { ord: number; name: string }): string {
  return `${theme.ord}. Tema: ${theme.name}`
}

/** Seçim listesi ve tablo satırı için: "MAT.10.1.2 — metin" ya da temanın artık sayfaları. */
export function nodeLabel(theme: { ord: number; name: string }, outcome: { code: string; text: string | null } | null): string {
  if (!outcome) return `${theme.ord}. Tema — karma / tekrar sayfaları`
  return outcome.text ? `${outcome.code} — ${outcome.text}` : `${outcome.code} — (metin bekleniyor)`
}
