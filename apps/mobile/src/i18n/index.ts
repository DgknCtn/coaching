import { tr } from './tr'

// ÇEVİRİ KATMANI. Bugün yalnız Türkçe; İngilizce altyapısı hazır (K-11 →
// metinler v1.1). Anahtarlar tiplidir: olmayan anahtar derlemede yakalanır.

type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? `${P}${K}`
    : T[K] extends { one: string; other: string }
      ? never
      : Leaves<T[K], `${P}${K}.`>
}[keyof T & string]

type Plurals<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? never
    : T[K] extends { one: string; other: string }
      ? `${P}${K}`
      : Plurals<T[K], `${P}${K}.`>
}[keyof T & string]

type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> }
export type Dictionary = Widen<typeof tr>
export type MessageKey = Leaves<typeof tr>
export type PluralKey = Plurals<typeof tr>
export type Locale = 'tr'

const dictionaries: Record<Locale, Dictionary> = { tr }
const locale: Locale = 'tr'

function lookup(key: string): unknown {
  return key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], dictionaries[locale])
}

function fill(text: string, params?: Record<string, string | number>): string {
  if (!params) return text
  return text.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m))
}

/** Metni döndürür; anahtar eksikse (yalnız tip dışı çağrıda) anahtarın kendisi. */
export function t(key: MessageKey, params?: Record<string, string | number>): string {
  const value = lookup(key)
  return typeof value === 'string' ? fill(value, params) : key
}

const pluralRules = new Intl.PluralRules(locale)

/** Sayılı metin: `tn('count.homework', 3)` → "3 ödev". */
export function tn(key: PluralKey, n: number): string {
  const forms = lookup(key) as { one: string; other: string }
  const form = pluralRules.select(n) === 'one' ? forms.one : forms.other
  return fill(form, { n: n.toLocaleString(locale) })
}
