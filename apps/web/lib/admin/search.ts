const fold = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** Aranan bütün sözcükler alanların birinde geçiyor mu (Türkçe harf duyarsız). */
export function matches(q: string, ...fields: (string | null | undefined)[]): boolean {
  const text = fold(fields.filter(Boolean).join(' '))
  return fold(q).split(/\s+/).filter(Boolean).every((w) => text.includes(w))
}
