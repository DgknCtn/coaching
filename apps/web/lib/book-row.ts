// Ödev Planlama'nın kitap satırı (Revize 4.0, madde 8-9): saf hesap.

const NOISE = [
  /\d{1,2}\s*\.?\s*s[ıi]n[ıi]f/gi,
  /\b(TYT|AYT|YKS|LGS|YDT|MSÜ)\b/gi,
  /soru bankas[ıi]|konu anlat[ıi]m(l[ıi])?|soru kitab[ıi]|ders kitab[ıi]/gi,
]

/** "Parkur 10.Sınıf Matematik" → "Parkur". Ders ve sınıf satırda zaten yazıyor;
 *  geriye ad kalmıyorsa ya da başka kitapla karışıyorsa tam ad döner. */
export function shortBookTitles(books: { bookId: string; title: string; subject: string | null }[]): Map<string, string> {
  const shorten = (b: (typeof books)[number]) => {
    let t = NOISE.reduce((s, re) => s.replace(re, ' '), b.title)
    for (const word of (b.subject ?? '').split(/\s+/).filter(w => w.length > 2)) t = t.replace(new RegExp(`(^|\\s)${word}(?=\\s|$)`, 'gi'), ' ')
    t = t.replace(/\s+/g, ' ').replace(/^[\s\-–·|]+|[\s\-–·|]+$/g, '')
    return t.length >= 3 ? t : b.title
  }
  const short = books.map(b => [b, shorten(b)] as const)
  return new Map(short.map(([b, t]) => [b.bookId, short.filter(([, x]) => x === t).length > 1 ? b.title : t]))
}

const MAX_VISIBLE = 4

/** Dörtten çoksa son kullanılan dördü görünür (açık kitap hep içindedir);
 *  sıra kitapların kendi sırasıdır, tıklayınca düğmeler yer değiştirmez. */
export function visibleBooks<T extends { bookId: string }>(books: T[], recentIds: string[], activeId: string | null): { shown: T[]; hidden: T[] } {
  if (books.length <= MAX_VISIBLE) return { shown: books, hidden: [] }
  const rank = (b: T) => {
    const i = recentIds.indexOf(b.bookId)
    return i === -1 ? recentIds.length : i
  }
  const keep = new Set([...books].sort((a, b) => rank(a) - rank(b)).slice(0, MAX_VISIBLE).map(b => b.bookId))
  if (activeId && !keep.has(activeId) && books.some(b => b.bookId === activeId)) {
    keep.delete([...keep][MAX_VISIBLE - 1])
    keep.add(activeId)
  }
  return { shown: books.filter(b => keep.has(b.bookId)), hidden: books.filter(b => !keep.has(b.bookId)) }
}

const level = (s: string | null | undefined) => s?.match(/\d{1,2}/)?.[0] ?? null
const same = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && a.toLocaleLowerCase('tr') === b.toLocaleLowerCase('tr')

/** "+" penceresi: arama yokken yalnız öğrencinin sınıfı ve seçili ders; ikisine
 *  de uyan yoksa derse, o da yoksa sınıfa uyanlar. */
export function suggestedPoolBooks<T extends { title: string; subject: string | null; levelExam: string | null }>(
  pool: T[],
  grade: string | null,
  subject: string | null
): T[] {
  const byGrade = (b: T) => level(grade) !== null && (level(b.levelExam) ?? level(b.title)) === level(grade)
  const bySubject = (b: T) => same(b.subject, subject)
  for (const fits of [(b: T) => byGrade(b) && bySubject(b), bySubject, byGrade]) {
    const hit = pool.filter(fits)
    if (hit.length) return hit
  }
  return pool
}
