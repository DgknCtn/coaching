// ÖĞRENCİNİN ÖDEV KARTI (web-ux-plan O2): ödev ve kitap başına tek kart.
//
//   "Sinir Sistemi, sayfa 4–27"
//   "24 sayfanın 5'i gönderildi, onay bekliyor. 19 sayfa gecikti."
//   [Hepsini bitirdim]   Şu sayfaya kadar [ ] [Bitirdim]
//
// Web ve mobil aynı kartı çizer; hangi işin gönderileceği burada seçilir.

import { sortHomeworkItems } from './homework-status'
import { describeUnits, rangeText } from './work-range'
import { summarizeWork, type WorkSummary } from './work-summary'

export interface CardItem {
  id: string
  status: string
  rejected_at: string | null
  teacher_note: string | null
  book_id: string | null
  books: { title: string; tracking_mode?: string | null } | null
  book_sections: { id: string; title: string; order_index?: number | null } | null
  book_tests: { id?: string; title: string; order_index?: number | null; page_start?: number | null } | null
}

export interface WorkCard<T extends CardItem = CardItem> {
  key: string
  bookId: string | null
  bookTitle: string
  trackingMode: string
  /** "Sinir Sistemi, sayfa 4–27" */
  what: string
  /** Bir kısmı bittiyse kalanı: "sayfa 9–27". */
  remaining: string | null
  items: T[]
  /** Öğrencinin şimdi gönderebileceği. */
  pending: T[]
  /** Gönderilmiş, onaylanmamış: geri alınabilir. */
  submitted: T[]
  /** Çevrimdışı kuyrukta bekleyen (mobil). */
  queued: T[]
  summary: WorkSummary
  returned: { what: string; note: string | null }[]
  /** "Şu sayfaya kadar" nasıl sorulur; tek iş kaldıysa null. */
  upTo: 'number' | 'list' | null
}

/** Sayfa takipli kitapta gerçek sayfa numarası (022): iki alan aynı değeri taşır. */
const unitNumber = (i: CardItem) => i.book_tests?.order_index ?? i.book_tests?.page_start ?? null

/** Çalışmaların okunur adı: "Türev, test 1–4 · Limit, test 2". */
export const describeItems = (items: readonly CardItem[], mode: string) =>
  describeUnits(items.map(i => ({ sectionTitle: i.book_sections?.title ?? null, orderIndex: unitNumber(i) })), mode)

/** Tek çalışma; numarası yoksa kendi adı: "Karma, Genel tekrar". */
export const describeItem = (item: CardItem, mode: string) =>
  unitNumber(item) === null
    ? [item.book_sections?.title, item.book_tests?.title].filter(Boolean).join(', ') || 'Çalışma'
    : describeItems([item], mode)

const sectionCount = (items: readonly CardItem[]) => new Set(items.map(i => i.book_sections?.id ?? null)).size

function remainingText(all: readonly CardItem[], open: readonly CardItem[], mode: string) {
  if (open.length === 0 || open.length === all.length) return null
  if (sectionCount(all) > 1) return describeItems(open, mode)
  return rangeText(open.flatMap(i => unitNumber(i) ?? []), mode) || null
}

function returnedNotes(items: readonly CardItem[], mode: string) {
  const byNote = new Map<string | null, CardItem[]>()
  for (const i of items) {
    if (i.status !== 'pending' || !i.rejected_at) continue
    const note = i.teacher_note?.trim() || null
    byNote.set(note, [...(byNote.get(note) ?? []), i])
  }
  return [...byNote].map(([note, of]) => ({ what: describeItems(of, mode), note }))
}

// Test numarası her bölümde baştan başlar; sayı tek başına yalnız sayfa
// takipli kitapta ya da kalan iş tek bölümdeyken anlamlı.
function upToOf(pending: readonly CardItem[], mode: string): WorkCard['upTo'] {
  if (pending.length < 2) return null
  const oneScale = mode === 'page' || sectionCount(pending) === 1
  return oneScale && pending.every(i => unitNumber(i) !== null) ? 'number' : 'list'
}

export function workCards<T extends CardItem>(
  batch: { due_date: string | null; homework_items: readonly T[] | null },
  { queued = new Set(), today }: { queued?: ReadonlySet<string>; today?: Date } = {}
): WorkCard<T>[] {
  const items = sortHomeworkItems(
    (batch.homework_items ?? [])
      .filter(i => i.status !== 'cancelled')
      .map(item => ({ item, sectionOrderIndex: item.book_sections?.order_index, unitOrderIndex: unitNumber(item) }))
  ).map(o => o.item)

  const byBook = new Map<string, T[]>()
  for (const i of items) {
    const key = i.book_id ?? i.books?.title ?? '—'
    byBook.set(key, [...(byBook.get(key) ?? []), i])
  }

  return [...byBook]
    .map(([key, of]) => {
      const mode = of[0].books?.tracking_mode ?? 'test'
      const open = of.filter(i => i.status === 'pending')
      const pending = open.filter(i => !queued.has(i.id))
      return {
        key,
        bookId: of[0].book_id,
        bookTitle: of[0].books?.title ?? 'Kitap',
        trackingMode: mode,
        what: describeItems(of, mode),
        remaining: remainingText(of, open, mode),
        items: of,
        pending,
        submitted: of.filter(i => i.status === 'pending_approval'),
        queued: open.filter(i => queued.has(i.id)),
        summary: summarizeWork(of.map(i => ({ status: i.status, dueDate: batch.due_date, trackingMode: mode })), today),
        returned: returnedNotes(of, mode),
        upTo: upToOf(pending, mode),
      }
    })
    .sort((a, b) => a.bookTitle.localeCompare(b.bookTitle, 'tr'))
}

/** Seçilen sayfaya (sayı) ya da çalışmaya (kimlik) kadar gönderilmemişler, o dahil. */
export function pendingUpTo<T extends CardItem>(card: WorkCard<T>, to: number | string): T[] {
  if (typeof to === 'number') return card.pending.filter(i => (unitNumber(i) ?? Infinity) <= to)
  return card.pending.slice(0, card.pending.findIndex(i => i.id === to) + 1)
}
