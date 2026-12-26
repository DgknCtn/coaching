/** Gömülü sorgudan gelen bölüm; parça (fasikül) adı varsa birlikte okunur. */
export interface SectionWithPart {
  title: string
  book_parts?: { title: string } | { title: string }[] | null
}

/**
 * "2.Fasikül | EBOB - EKOK". Sayfa numarası her fasikülde baştan başlayan
 * kitapta "sf. 51" tek başına dört ayrı yeri gösterebiliyor; Ödev Planlama
 * sepetiyle aynı biçim (homework-builder.tsx).
 */
export function sectionWithPart(section: SectionWithPart | null): string | null {
  if (!section) return null
  const part = Array.isArray(section.book_parts) ? section.book_parts[0] : section.book_parts
  return part?.title ? `${part.title} | ${section.title}` : section.title
}
