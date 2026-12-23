import type { TrailDay } from './week-trail'

// DENEMENİN ÖRNEK VERİSİ. Sabittir: hesap, ağ ya da veritabanı yok
// (mobilde tests/tanitim.test.tsx korur). Mobil karşılama, web ana
// sayfası ve web demosu aynı haftayı gösterir. Kişi ve kitap adları uydurmadır.

export const TODAY = '2026-01-08' // perşembe

const days = (counts: [total: number, done: number][]): TrailDay[] => counts.map(([total, done], i) => ({ date: `2026-01-${String(5 + i).padStart(2, '0')}`, total, done }))

export const NAME = 'Elif Kaplan'
export const BOOK = 'Problemler Soru Bankası'

/** Öğretmenin 3. adımı: onay ve yeni ödevle dolan hafta. */
export const TEACHER_WEEK = days([[2, 2], [2, 2], [1, 1], [2, 2], [1, 0], [1, 0], [0, 0]])
/** Öğrencinin haftası: bugün iki çalışma var. */
export const studentWeek = (done: number) => days([[2, 2], [1, 1], [2, 2], [2, done], [1, 0], [2, 0], [0, 0]])

export const PARENT_WEEK = { total: 12, done: 9, soFar: 9, lastSoFar: 6 }
export const PARENT_TRAIL = days([[3, 3], [3, 3], [2, 2], [2, 1], [1, 0], [1, 0], [0, 0]])
export const PARENT_WEEKS = [5, 6, 8, 7, 10, 9]

export const PAGE_RANGES = ['42–56', '57–70', '71–84'] as const
