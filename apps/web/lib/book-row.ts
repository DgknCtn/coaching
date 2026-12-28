// Ödev Planlama'nın kitap satırı (Revize 4.0, madde 8-9): saf hesap.

/** Düğmede bu uzunluğa kadar kitabın tam adı yazılır. */
const MAX_TITLE = 34

const EXAM = /(?<!\S)(?:TYT|AYT|YKS|LGS|YDT|MSÜ)(?:\s*[-+/]\s*(?:TYT|AYT))?(?!\S)/i
const GRADE = /(?<!\S)\d{1,2}\s*\.?\s*s[ıi]n[ıi]f(?!\S)/i
/** Tür, sondan kesilmek yerine kısa adıyla yazılır (Revize 4.1 D5). */
const TYPES: [RegExp, string][] = [
  [/(?<!\S)(?:konu\s+özetli\s+)?(?:tematik\s+)?(?:soru\s+(?:bankas[ıi]|kitab[ıi]|serisi|b\.)|s\.\s*b\.?)(?:\s+seti)?(?!\S)/i, 'SB'],
  [/(?<!\S)(?:konu|tema)\s+anlat[ıi]m(?:[ıi]|l[ıi])?(?:\s+(?:seti|serisi|modülleri|kitab[ıi]))?(?!\S)/i, 'Anlatım'],
  [/(?<!\S)(?:konu\s+)?deneme(?:leri|si|ler)?(?!\S)/i, 'Deneme'],
  [/(?<!\S)fasikül(?:ü|leri|ler)?(?!\S)/i, 'Fasikül'],
]

const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/^[\s\-–·|]+|[\s\-–·|]+$/g, '')
const lower = (s: string) => s.toLocaleLowerCase('tr')

interface TitledBook {
  bookId: string
  title: string
  subject: string | null
  publisher?: string | null
}

/** Uzundan kısaya adaylar: tam ad, "Orijinal TYT-AYT · Geometri SB", "Orijinal · Geometri SB". */
function titleCandidates(b: TitledBook): string[] {
  const stem = tidy((b.publisher ?? '').replace(/yay[ıi]n(?:lar[ıi]|c[ıi]l[ıi]k|evi)?/i, ' '))
  const known = !stem || lower(b.title).includes(lower(stem.split(' ')[0]))
  const full = known || stem.length + b.title.length >= MAX_TITLE ? tidy(b.title) : `${stem} ${tidy(b.title)}`

  const level = (full.match(EXAM) ?? full.match(GRADE))?.[0] ?? ''
  const type = TYPES.find(([re]) => re.test(full))
  if (!type) return [full]
  const rest = tidy(full.replace(type[0], ' ').replace(level, ' '))
  // Ders adı yazıyorsa ondan, yazmıyorsa yayın adından sonra bölünür.
  const at = b.subject ? lower(` ${rest} `).indexOf(` ${lower(b.subject)} `) : -1
  const cut = at >= 0 ? at : stem && lower(rest).startsWith(`${lower(stem)} `) ? stem.length : rest.includes(' ') ? rest.indexOf(' ') : rest.length
  const head = tidy(rest.slice(0, cut))
  const topic = tidy(rest.slice(cut))
  const subjectLength = at >= 0 ? b.subject!.length : topic.length
  const tail = tidy(`${topic.slice(0, subjectLength)} ${type[1]} ${topic.slice(subjectLength)}`)
  const compact = (parts: string[]) => [tidy(parts.join(' ')), tail].filter(Boolean).join(' · ')
  return [...new Set([full, compact([head, level]), compact([head])])]
}

/** Kitap düğmesinin adı: yayın, sınav, ders ve tür anlaşılır kalır; satırda aynı
 *  adla iki kitap durmaz. */
export function shortBookTitles(books: TitledBook[]): Map<string, string> {
  const options = books.map(titleCandidates)
  // Sığan ilk aday; hiçbiri sığmıyorsa en kısası (metin kesilmez).
  const pick = options.map(o => {
    const i = o.findIndex(t => t.length <= MAX_TITLE)
    return i === -1 ? o.length - 1 : i
  })
  const label = (i: number) => options[i][pick[i]]
  const twins = (i: number) => books.some((_, j) => j !== i && lower(label(j)) === lower(label(i)))
  // Karışan adlar birlikte bir uzun adaya çıkar.
  for (let step = 0; step < 2; step++) {
    const clash = books.map((_, i) => i).filter(i => pick[i] > 0 && twins(i))
    for (const i of clash) pick[i]--
  }
  const seen = new Map<string, number>()
  return new Map(
    books.map((b, i) => {
      const n = (seen.get(lower(label(i))) ?? 0) + 1
      seen.set(lower(label(i)), n)
      return [b.bookId, n > 1 ? `${label(i)} (${n})` : label(i)]
    })
  )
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
