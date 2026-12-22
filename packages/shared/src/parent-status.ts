// VELİ EKRANININ ÜST ÖZETİ — KARAR MANTIĞI (PRD · B01, B08)
//
// ============================================================
// NEDEN SAYFADAN AYRILDI
//
// Bu karar eskiden `app/(dashboard)/parent/page.tsx` içinde iki satırdı:
//
//   const hasActivity = bookProgress.length > 0 || totalBatchCount > 0
//   const onTrack = hasActivity && overdueCount === 0
//
// Ve sayfanın gövdesinde gömülü olduğu için test EDİLEMİYORDU. Ölçülen
// kusur tam da bu iki satırdaydı: ödev sorgusu düştüğünde
// `overdueCount` 0'a, kitap verisi geldiyse `hasActivity` true'ya düşüyor
// ve veliye "Her şey yolunda" gösteriliyordu.
//
// Ürünün en güven verici cümlesini üreten karar, en çok korunması
// gereken karardır. Saf fonksiyon olarak burada; testi
// `tests/parent-status.test.ts`.
//
// ============================================================
// "BİLİNMİYOR" AYRI BİR SONUÇ
//
// Girdilerde `null` "bilinmiyor" demek, `0` "yok" demek. Bu ayrım
// bilerek tipte taşınıyor: iki durumu aynı değerle ifade etmek,
// kusurun kaynağıydı.
// ============================================================

import { deriveBatchState, isOpenBatch, overdueDays } from './homework-status'
import type { UnitMode } from './unit-labels'
import { overdueSentence } from './work-summary'

/** Teslim günü geçmiş bir ödevin tek kitabı. */
export interface OverdueWork {
  name: string
  /** Gönderilmemiş çalışma sayısı. */
  count: number
  unit: UnitMode
  days: number
}

export interface BatchSummary {
  /** Teslim tarihi geçmiş işler, en çok geciken önce. */
  overdue: OverdueWork[]
  /** Henüz kapanmamış grup sayısı. */
  open: number
  /** Toplam aktif grup sayısı. */
  total: number
}

type Nested<T> = T | T[] | null | undefined

/** Durum sorgusunun satırı (loaders/parent-overview.ts). */
export interface ParentBatchRow {
  title: string | null
  due_date: string | null
  homework_items:
    | { status: string; rejected_at: string | null; books?: Nested<{ title: string; tracking_mode: string | null }> }[]
    | null
}

/**
 * Aktif ödevlerin özeti. Geciken iş KİTAP KİTAP sayılır: ödevin kendi adı
 * ("3. Ödev Planı") veliye bir şey anlatmaz. Öğrencinin gönderdiği iş
 * gecikme sayılmaz (web-ux-plan §2.0).
 */
export function parentBatchSummary(batches: readonly ParentBatchRow[], today?: Date): BatchSummary {
  const overdue: OverdueWork[] = []
  let open = 0
  for (const batch of batches) {
    const items = batch.homework_items ?? []
    const state = deriveBatchState({ dueDate: batch.due_date, items, today })
    if (isOpenBatch(state)) open++
    if (state !== 'overdue') continue

    const byName = new Map<string, OverdueWork>()
    for (const item of items) {
      if (item.status !== 'pending') continue
      const book = Array.isArray(item.books) ? item.books[0] : item.books
      const name = book?.title ?? batch.title ?? 'Kitap'
      const work = byName.get(name)
      if (work) work.count++
      else byName.set(name, { name, count: 1, unit: book ? (book.tracking_mode ?? 'test') : null, days: overdueDays(batch.due_date, today) })
    }
    overdue.push(...byName.values())
  }
  overdue.sort((a, b) => b.days - a.days || b.count - a.count)
  return { overdue, open, total: batches.length }
}

export type ParentBanner =
  /** Ödev durumu alınamadı: ne uyarı ne olumlu özet gösterilebilir. */
  | { kind: 'unknown' }
  /** `title` en çok geciken iş; `more` en çok iki iş daha ve kalanın sayısı. */
  | { kind: 'overdue'; title: string; more: string[] }
  /** Gecikme olmadığı BİLİNİYOR ve gösterilecek bir etkinlik var. */
  | { kind: 'noOverdue'; open: number }
  /** Hiçbir şey söylenmez: etkinlik yok ya da bilinmiyor. */
  | { kind: 'none' }

/**
 * Veli ekranının üst bandında ne yazacağına karar verir.
 *
 * @param batchSummary Ödev gruplarının özeti; sorgu düştüyse `null`.
 * @param bookCount Aktif kitap sayısı; sorgu düştüyse `null`.
 */
export function parentStatusBanner(
  batchSummary: BatchSummary | null,
  bookCount: number | null
): ParentBanner {
  // Gecikme sayısı bilinmiyorsa, her iki yön de yalan olur: "gecikme var"
  // diyemeyiz (bilmiyoruz), "gecikme yok" diyemeyiz (bilmiyoruz).
  if (batchSummary === null) return { kind: 'unknown' }

  if (batchSummary.overdue.length > 0) {
    const [title, ...more] = batchSummary.overdue.slice(0, 3).map(overdueSentence)
    const rest = batchSummary.overdue.length - 3
    return { kind: 'overdue', title, more: rest > 0 ? [...more, `${rest} ödev daha gecikiyor.`] : more }
  }

  // ETKİNLİK YALNIZ BİLİNEN VERİDEN.
  //
  // Ödev grubu varsa etkinlik kesin vardır. Yoksa karar kitaba kalır;
  // kitap sayısı da bilinmiyorsa olumlu özet GÖSTERİLMEZ. "Gecikmiş
  // çalışma görünmüyor" demek için ortada görünen bir çalışma olmalı.
  const hasActivity = batchSummary.total > 0 || (bookCount !== null && bookCount > 0)
  if (!hasActivity) return { kind: 'none' }

  return { kind: 'noOverdue', open: batchSummary.open }
}
