/** Avatardaki harfler: ad ile son soyadın baş harfi ("Elif Su Kaya" → "EK"). Web ve mobil aynısını yazar. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const pick = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts.slice(0, 1)
  return pick.map(p => Array.from(p)[0] ?? '').join('').toLocaleUpperCase('tr') || '?'
}
