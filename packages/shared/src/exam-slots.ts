// YAZILI DÜZENİ (Revize 5.0 · madde 6, sol sütun): okul dersi başına
// "1. Dönem 1. Yazılı … 2. Dönem 2. Yazılı" yerleri. Sınav kaydında dönem
// ve yazılı boşsa (207 öncesi) ADINDAN okunur; kayıt değiştirilmez.

export interface ExamSlot {
  term: 1 | 2
  examNo: number
}

export const STANDARD_SLOTS: ExamSlot[] = [
  { term: 1, examNo: 1 },
  { term: 1, examNo: 2 },
  { term: 2, examNo: 1 },
  { term: 2, examNo: 2 },
]

export const slotLabel = (s: ExamSlot) => `${s.term}. Dönem ${s.examNo}. Yazılı`
export const slotKey = (s: ExamSlot) => `${s.term}-${s.examNo}`

/** "1.Dönem 2.Ortak Yazılı (Senaryo 3)" → 1. dönem 2. yazılı. Emin değilse null. */
export function slotFromName(name: string): ExamSlot | null {
  const t = name.toLocaleLowerCase('tr')
  if (/mazeret|telafi/.test(t)) return null
  const term = /([12])\s*\.?\s*d[öo]nem/.exec(t)
  const no = /([1-5])\s*\.?\s*(?:ortak\s+)?(?:yaz[ıi]l[ıi]|s[ıi]nav)/.exec(t)
  return term && no ? { term: Number(term[1]) as 1 | 2, examNo: Number(no[1]) } : null
}

/** Eğitim yılı eylülde başlar: 2027-01-12 → "2026-2027". */
export function schoolYearOf(date: string): string {
  const [y, m] = date.split('-').map(Number)
  const start = m >= 9 ? y : y - 1
  return `${start}-${start + 1}`
}

/**
 * Okulun açılışı: eylülün ikinci pazartesisi (2025: 8 Eylül, 2026: 14 Eylül).
 * MEB başka bir gün açıklarsa buraya yazılır.
 */
const ANNOUNCED_OPENING: Record<number, string> = { 2026: '2026-09-14' }
export function schoolOpening(schoolYear: string): string {
  const y = Number(schoolYear.slice(0, 4))
  if (ANNOUNCED_OPENING[y]) return ANNOUNCED_OPENING[y]
  const dow = new Date(Date.UTC(y, 8, 1)).getUTCDay()
  const firstMonday = 1 + ((8 - dow) % 7)
  return `${y}-09-${String(firstMonday + 7).padStart(2, '0')}`
}

export interface SchoolCourse {
  grade: number
  subject: string
}

/** Kapsam bir okul dersi mi: "11. Sınıf Matematik". TYT/AYT kapsamı değildir. */
export function schoolCourseOf(scope: { name: string; subject?: string | null; levelExam?: string | null }): SchoolCourse | null {
  const m = /^\s*(\d{1,2})\s*\.\s*s[ıi]n[ıi]f\s*(.*?)\s*(?:20\d{2}\s*-\s*20\d{2})?\s*$/i.exec(scope.name)
  const level = /^(\d{1,2})\s*\.\s*S[ıi]n[ıi]f$/i.exec(scope.levelExam?.trim() ?? '')
  const grade = m ? Number(m[1]) : level ? Number(level[1]) : null
  const subject = scope.subject?.trim() || m?.[2] || (level ? scope.name.trim() : '')
  return grade && subject ? { grade, subject } : null
}

/** "11. Sınıf", "11" ya da "11. Sınıf · YKS" → 11. */
export function gradeNumber(gradeLevel: string | null | undefined): number | null {
  const n = Number(/\d{1,2}/.exec(gradeLevel ?? '')?.[0])
  return n >= 1 && n <= 12 ? n : null
}

export const sameSubject = (a: string, b: string) => a.trim().toLocaleLowerCase('tr') === b.trim().toLocaleLowerCase('tr')

/**
 * Dağılım ve konu bağı yokken ÖNERİ: ders saatleri yıla yayıldığında sınav
 * gününe kadar başlamış temalar. Öğretmen ekler ya da çıkarır.
 */
export function themesUntil<T extends { ord: number; hours: number | null }>(themes: readonly T[], examDate: string): T[] {
  const year = schoolYearOf(examDate)
  const day = (d: string) => Date.parse(`${d}T00:00:00Z`)
  const from = day(schoolOpening(year))
  const passed = Math.max(0, (day(examDate) - from) / (day(`${year.slice(5)}-06-20`) - from))
  const total = themes.reduce((s, t) => s + (t.hours ?? 0), 0)
  let before = 0
  return [...themes]
    .sort((a, b) => a.ord - b.ord)
    .filter((t, i) => {
      const starts = total ? before / total : i / themes.length
      before += t.hours ?? 0
      return starts < passed || i === 0
    })
}
