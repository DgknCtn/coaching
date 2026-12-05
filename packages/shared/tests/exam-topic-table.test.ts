import { describe, expect, it } from 'vitest'
import { buildTopicTable, type AssignmentInput, type CompletionInput } from '../src/exam-topic-table'

// İz Revize 3.0 · Ekran 4, Doğa'nın 1. konusu (sayfadaki örnek):
//   Parkur B1 sf. 2-26 (25 sf): 1, 3, 10 Eki ödevlerinde verildi; hepsi
//     sınavdan önce çözüldü.
//   Kondisyon sf. 3-16 (14 sf): 3 ödevde tekrarlarla verildi; çözülmedi.
//   Kondisyon sf. 17-29, 36-38 (16 sf): 8 Kasım'da, SINAVDAN SONRA verildi.
// Beklenen: kitapta 55 · verilen 39 (+16) · çözülen 25 · %64.

const pages = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`)
const parkur = pages('p', 25)
const kond1 = pages('k', 14)
const kond2 = pages('m', 16)

const assignments: AssignmentInput[] = [
  ...parkur.map((u, i) => ({ unitId: u, batchId: ['b1', 'b2', 'b3'][i % 3], date: ['2026-10-01', '2026-10-03', '2026-10-10'][i % 3] })),
  // Kondisyon 3-16 üç ödevde; bazı sayfalar birden çok kez.
  ...kond1.map(u => ({ unitId: u, batchId: 'c1', date: '2026-10-01' })),
  ...kond1.slice(0, 10).map(u => ({ unitId: u, batchId: 'c2', date: '2026-10-03' })),
  ...kond1.slice(0, 9).map(u => ({ unitId: u, batchId: 'c3', date: '2026-10-10' })),
  ...kond2.map(u => ({ unitId: u, batchId: 'late', date: '2026-11-08' })),
]
const completions: CompletionInput[] = [
  ...parkur.map(u => ({ unitId: u, date: '2026-10-20' })),
  // Sınavdan sonra çözülen: "+" olarak ayrı.
  ...kond2.slice(0, 5).map(u => ({ unitId: u, date: '2026-11-20' })),
]

const table = buildTopicTable({
  examDate: '2026-11-05',
  topics: [
    { id: 'trig', name: 'Dik Üçgende Trigonometrik Oranlar ve Özdeşlikler', planStart: '2026-09-14', planEnd: '2026-09-27', inScope: true },
    { id: 'sin', name: 'Sinüs-Kosinüs Teoremleri ve Üçgen Problemleri', planStart: '2026-10-12', planEnd: '2026-10-25', inScope: true },
    { id: 'later', name: 'Sonraki Konu', planStart: '2026-11-10', planEnd: '2026-11-20', inScope: false },
  ],
  sections: [
    { id: 'B1', bookTitle: 'Parkur 10', title: 'B1 Dik üçgende trigonometri', pageStart: 2, pageEnd: 26, topicIds: ['trig'], unitIds: parkur, unitLabel: 'sayfa' },
    { id: 'K1', bookTitle: 'Kondisyon 10', title: 'Trigonometrik oranlar', pageStart: 3, pageEnd: 16, topicIds: ['trig'], unitIds: kond1, unitLabel: 'sayfa' },
    { id: 'K2', bookTitle: 'Kondisyon 10', title: 'Özdeşlikler, özel açılar', pageStart: 17, pageEnd: 38, topicIds: ['trig'], unitIds: kond2, unitLabel: 'sayfa' },
  ],
  assignments,
  completions,
  questions: [
    { topicId: 'trig', points: 2, maxPoints: 15 },
    { topicId: 'trig', points: 10, maxPoints: 15 },
    { topicId: 'sin', points: 20, maxPoints: 20 },
  ],
})

describe('konu tablosu (Doğa · 1. konu)', () => {
  const trig = table.topics.find(t => t.id === 'trig')!
  it('kitapta 55 · verilen 39 (+16 sınavdan sonra) · çözülen 25 · %64 · sınav 12/30', () => {
    expect(trig.bookUnits).toBe(55)
    expect(trig.assigned).toBe(39)
    expect(trig.assignedAfter).toBe(16)
    expect(trig.completed).toBe(25)
    expect(Math.round(trig.rate! * 100)).toBe(64)
    expect(trig.exam).toEqual({ got: 12, max: 30 })
  })
  it('aynı sayfa bir kez sayılır; tekrar "kaç kez"de görünür', () => {
    const k1 = trig.sections.find(s => s.id === 'K1')!
    expect(k1.assigned).toBe(14)
    expect(k1.assignedTimes).toBe(33)
    expect(k1.repeatedUnits).toBe(10)
    expect(k1.assignmentDates).toEqual(['2026-10-01', '2026-10-03', '2026-10-10'])
    expect(k1.assignedBatches).toBe(3)
    expect(k1.rate).toBe(0)
  })
  it('aynı gün verilen iki ödev iki ödev sayılır', () => {
    const t = buildTopicTable({
      examDate: '2026-11-05',
      topics: [{ id: 'x', name: 'X', planStart: null, planEnd: null, inScope: true }],
      sections: [{ id: 's', bookTitle: 'K', title: 'S', pageStart: 1, pageEnd: 2, topicIds: ['x'], unitIds: ['u1', 'u2'], unitLabel: 'sayfa' }],
      assignments: [
        { unitId: 'u1', batchId: 'a', date: '2026-10-03' },
        { unitId: 'u2', batchId: 'b', date: '2026-10-03' },
      ],
      completions: [],
      questions: [],
    })
    expect(t.topics[0].assignedBatches).toBe(2)
    expect(t.topics[0].assignmentDates).toEqual(['2026-10-03'])
  })
  it('sınavdan sonra verilen ve çözülen "sınava kadar" sayılmaz; "+" olarak ayrılır', () => {
    const k2 = trig.sections.find(s => s.id === 'K2')!
    expect(k2.assigned).toBe(0)
    expect(k2.assignedAfter).toBe(16)
    expect(k2.completed).toBe(0)
    expect(k2.completedAfter).toBe(5)
    // Hiç ödev verilmemiş: oran yok ("—"), %0 değil.
    expect(k2.rate).toBeNull()
  })
  it('eşli bölümü olmayan konu: kitapta 0, oran yok; sınav sütunu yine gelir', () => {
    const sin = table.topics.find(t => t.id === 'sin')!
    expect(sin.bookUnits).toBe(0)
    expect(sin.rate).toBeNull()
    expect(sin.exam).toEqual({ got: 20, max: 20 })
  })
  it('toplam yalnız kapsamdaki konuları birleştirir; sınav tüm döküm', () => {
    expect(table.total.bookUnits).toBe(55)
    expect(table.total.exam).toEqual({ got: 32, max: 50 })
  })
})
