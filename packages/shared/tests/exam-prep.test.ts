import { describe, expect, it } from 'vitest'
import { bookPart, buildExamPrep, expectedPercent, ofSuffix, paceTone, resultTone, type PrepBook, type PrepSection } from '../src/exam-prep'
import { schoolCourseOf, schoolOpening, schoolYearOf, slotFromName } from '../src/exam-slots'
import { distributionsFor, isThemeRow, parseDistributionPaste, totalQuestions, unknownScenarioRows, type ExamDistribution } from '../src/exam-distribution'

// Plandaki "Deneme" satırları (Revize 5.0) sayılarıyla.
const units = (p: string, n: number) => Array.from({ length: n }, (_, i) => `${p}${i + 1}`)
const book = (id: string, part: PrepBook['part'], unitLabel = 'test'): PrepBook => ({ id, title: id, unitLabel, part, note: null })
const sec = (bookId: string, ids: string[], subKey: string | null = null): PrepSection => ({
  id: `${bookId}-${subKey}`, bookId, title: 'Bölüm', pageStart: null, pageEnd: null, unitIds: ids, groupKey: 'g', subKey,
})
const G = { key: 'g', name: 'Dörtgenler', hours: 62, questions: 7, hits: null, hitsTotal: null, notTaught: false, subs: [] }
const done = (ids: string[], date = '2026-12-01') => ids.map(unitId => ({ unitId, date }))
const base = {
  examDate: '2027-01-12', today: '2026-12-30', previousExamDate: '2026-11-05', hasResult: false,
  groups: [G], assignments: [], questions: [],
}

describe('yüzdeye giren kitaplar', () => {
  const sections = [sec('orijinal', units('o', 47)), sec('parkur', units('p', 124)), sec('345', units('m', 80))]
  const completions = done([...units('o', 31), ...units('p', 40)])
  it('31/47 + 40/124 = 71/171, %42; pekiştirme altta durur, yüzdeyi değiştirmez', () => {
    const r = buildExamPrep({ ...base, sections, completions, books: [book('orijinal', 'hedef'), book('parkur', 'hedef', 'sayfa'), book('345', 'pekistirme', 'sayfa')] })
    const g = r.groups[0]
    expect(g).toMatchObject({ done: 71, total: 171, percent: 42, tone: 'mid' })
    expect(g.books.map(b => b.percent)).toEqual([66, 32])
    expect(g.reinforcement).toMatchObject([{ title: '345', done: 0, total: 80 }])
  })
  it('rolü Ana Çalışma olunca 71/251, %28', () => {
    const r = buildExamPrep({ ...base, sections, completions, books: ['orijinal', 'parkur', '345'].map(b => book(b, 'hedef')) })
    expect(r.groups[0]).toMatchObject({ done: 71, total: 251, percent: 28 })
  })
  it('başka dersin kitabı yalnız artı yazar', () => {
    const r = buildExamPrep({
      ...base, sections: [...sections.slice(0, 2), sec('tyt', units('t', 90))], completions: [...completions, ...done(units('t', 5))],
      books: [book('orijinal', 'hedef'), book('parkur', 'hedef'), book('tyt', 'ek', 'sayfa')],
    })
    expect(r.groups[0]).toMatchObject({ percent: 42 })
    expect(r.groups[0].extra).toMatchObject([{ title: 'tyt', done: 5 }])
  })
  it('kapsam ve rol kuralı', () => {
    const exam = { scopeId: 's', courseLevel: '11. Sınıf' }
    const b = { scopeId: 's', role: null, levelExam: null, removed: false }
    expect(bookPart(b, exam)).toBe('hedef')
    expect(bookPart({ ...b, role: 'temel_olusturma' }, exam)).toBe('hedef')
    expect(bookPart({ ...b, role: 'yeniden_temas' }, exam)).toBe('pekistirme')
    expect(bookPart({ ...b, scopeId: 'tyt', role: 'ana_calisma' }, exam)).toBe('ek')
    expect(bookPart({ ...b, scopeId: null, levelExam: '11. Sınıf' }, exam)).toBe('hedef')
    expect(bookPart({ ...b, scopeId: null, levelExam: 'TYT' }, exam)).toBe('ek')
  })
})

describe('bugün beklenen ve renk', () => {
  it('5 Kasım → 12 Ocak, bugün 30 Aralık: %81; %85 yeşil, %42 sarı, %38 kırmızı', () => {
    const e = expectedPercent(base)
    expect(e).toBe(81)
    expect([85, 42, 38].map(p => paceTone(p, e))).toEqual(['good', 'mid', 'low'])
  })
  it('ilk yazılıda okulun açılışından; sınav günü %100', () => {
    expect(schoolOpening('2026-2027')).toBe('2026-09-14')
    expect(schoolOpening('2025-2026')).toBe('2025-09-08')
    expect(expectedPercent({ examDate: '2026-11-05', previousExamDate: null, today: '2026-10-10' })).toBe(50)
    expect(expectedPercent({ ...base, today: '2027-01-12' })).toBe(100)
  })
  it('yüzdenin eki okunuşa uyar', () => {
    expect([35, 42, 40, 66, 100, 0, 9, 20].map(n => n + ofSuffix(n))).toEqual(["35'i", "42'si", "40'ı", "66'sı", "100'ü", "0'ı", "9'u", "20'si"])
  })
  it('sonuçta doğrudan yüzde', () => {
    expect([80, 79, 50, 49].map(resultTone)).toEqual(['good', 'mid', 'mid', 'low'])
  })
  it('işlenmeyen konu gri ve hesaba girmez', () => {
    const r = buildExamPrep({
      ...base, groups: [G, { ...G, key: 'h', name: 'Trigonometri', notTaught: true }], completions: done(units('o', 5)),
      books: [book('b', 'hedef')], sections: [sec('b', units('o', 10)), { ...sec('b', units('z', 30)), id: 'z', groupKey: 'h' }],
    })
    expect(r.groups.map(g => [g.key, g.tone])).toEqual([['g', 'mid'], ['h', null]])
    expect(r.overall).toMatchObject({ done: 5, total: 10, percent: 50 })
  })
})

describe('ödev sayımı', () => {
  it('10 sayfa verildi, 4 onaylandı, kalanı aktif yükten çıkarıldı → 4 / 10; ikinci kez verilen bir kez', () => {
    const ids = units('s', 10)
    const r = buildExamPrep({
      ...base, hasResult: true, books: [book('b', 'hedef')], sections: [sec('b', units('s', 20))], completions: done(ids.slice(0, 4)),
      assignments: [
        ...ids.map((unitId, i) => ({ unitId, batchId: 'h1', date: '2026-11-20', released: i >= 4 })),
        { unitId: 's9', batchId: 'h2', date: '2026-11-27', open: true },
      ],
    })
    expect(r.groups[0]).toMatchObject({ assigned: 10, assignedDone: 4, open: 1, total: 20 })
  })
})

describe('yazılı yeri ve okul dersi', () => {
  it('eski sınav adından okunur, emin değilse boş', () => {
    expect(slotFromName('1. Dönem 2. Yazılı (Senaryo 3)')).toEqual({ term: 1, examNo: 2 })
    expect(slotFromName('1.Dönem 1.Ortak Yazılı')).toEqual({ term: 1, examNo: 1 })
    expect(slotFromName('1.Dönem 1.Sınav')).toEqual({ term: 1, examNo: 1 })
    expect(slotFromName('1.Yazılı')).toBeNull()
    expect(slotFromName('1. Dönem 1. Yazılı mazereti')).toBeNull()
  })
  it('TYT kapsamı okul dersi değil', () => {
    expect(schoolCourseOf({ name: '11. Sınıf Coğrafya 2026-2027' })).toEqual({ grade: 11, subject: 'Coğrafya' })
    expect(schoolCourseOf({ name: 'TYT Matematik', levelExam: 'TYT', subject: 'Matematik' })).toBeNull()
    expect(schoolYearOf('2027-01-12')).toBe('2026-2027')
  })
})

const dist = (no: number, rows: [string, string, number][]): ExamDistribution => ({
  id: `d${no}`, workspaceId: null, name: `S${no}`, kind: 'meb_senaryo', schoolYear: '2026-2027', grade: 11, subject: 'Matematik', term: 1, examNo: 2,
  scenarioNo: no, examDate: '2027-01-12', source: 'MEB', sourceDate: '2026-12-28', active: true,
  rows: rows.map(([label, themeId, questions]) => ({ label, themeId, outcomeId: `o-${label}`, outcomeCode: null, topicId: null, questions })),
})

describe('dağılım', () => {
  const all = [dist(2, [['A', 't1', 1], ['B', 't1', 2]]), dist(1, [['A', 't1', 2], ['C', 't2', 1]])]
  it('yalnız o yazılının etkin dağılımları, senaryo sırasıyla', () => {
    const q = { course: { grade: 11, subject: 'matematik' }, slot: { term: 1 as const, examNo: 2 }, schoolYear: '2026-2027' }
    expect(distributionsFor([...all, { ...dist(3, []), active: false }, { ...dist(4, []), examNo: 1 }], q).map(d => d.scenarioNo)).toEqual([1, 2])
  })
  it('senaryo bilinmiyorsa kaç senaryoda çıktığı yazar, soru sayısı tahmin edilmez', () => {
    const rows = unknownScenarioRows(all, id => (id === 't1' ? 'Şekiller' : 'İstatistik'))
    expect(rows.every(r => r.questions === null && r.scenarioTotal === 2)).toBe(true)
    expect(rows.filter(r => !isThemeRow(r)).map(r => [r.label, r.scenarioHits])).toEqual([['A', 2], ['B', 1], ['C', 1]])
    expect(rows.filter(isThemeRow).map(r => [r.label, r.scenarioHits])).toEqual([['Şekiller', 2], ['İstatistik', 1]])
  })
})

describe('Excel yapıştırma', () => {
  const d = { schoolYear: '2026-2027', subject: 'Matematik', source: 'MEB', sourceDate: '2026-12-28' }
  it('uzun biçim', () => {
    const r = parseDistributionPaste(
      ['Sınıf\tDönem\tYazılı\tSenaryo\tÖğrenme çıktısı kodu\tKonu\tSoru sayısı\tTarih', '11\t1\t2\t3\tMAT.11.2.1\tDörtgenler\t7\t12.01.2027', '11\t1\t2\t3\tMAT.11.1.1\tİstatistik\t2\t12.01.2027', '9\t1\t2\tÜlke geneli\tMAT.9.1.1\tSayılar\t4\t'].join('\n'), d)
    expect(r.errors).toEqual([])
    expect(r.items).toHaveLength(2)
    expect(r.items[0]).toMatchObject({ kind: 'meb_senaryo', grade: 11, term: 1, examNo: 2, scenarioNo: 3, examDate: '2027-01-12' })
    expect(totalQuestions(r.items[0].rows)).toBe(9)
    expect(r.items[1]).toMatchObject({ kind: 'ulke_geneli', scenarioNo: null })
  })
  it('geniş biçim: her senaryo sütun, boş hücre soru yok', () => {
    const r = parseDistributionPaste('Sınıf\tYazılı\tKod\tKonu\t1. Senaryo\tSenaryo 2\n10. Sınıf\t1. Dönem 2. Yazılı\tMAT.10.3.1\tSayılar\t2\t\n10\t2\tMAT.10.3.2\tBölünebilme\t1\t3', d)
    expect(r.errors).toEqual([])
    expect(r.items.map(i => [i.scenarioNo, totalQuestions(i.rows)])).toEqual([[1, 3], [2, 3]])
  })
  it('okunamayan satır sessizce atılmaz', () => {
    const r = parseDistributionPaste('Sınıf\tYazılı\tSenaryo\tKod\tKonu\tSoru\n11\t2\t1\tMAT.10.1.1\tX\t2\n11\t2\t1\tMAT.11.1.1\tY\tiki', d)
    expect(r.items).toEqual([])
    expect(r.errors.map(e => e.line)).toEqual([2, 3])
    expect(parseDistributionPaste('Konu\tSoru\nA\t1', d).errors[0].error).toContain('Sınıf')
  })
})
