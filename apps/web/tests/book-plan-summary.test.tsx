import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BookPlanStrip } from '@/components/shared/book-plan-strip'
import { bookPlanSummary } from '@/lib/book-plan-summary'
import { sectionWithPart } from '@/lib/section-label'

const today = new Date('2026-12-26T09:00:00Z')
const base = { startDate: '2026-12-06', targetEndDate: '2027-02-24', totalUnits: 80, trackingMode: 'page' as const, today }
const STUDENT = 'app/(dashboard)/teacher/students/[studentId]'

describe('bookPlanSummary: bitiş, yüzde ve tempo tek bakışta', () => {
  it('geride olan kitap', () => {
    const s = bookPlanSummary({ ...base, completedUnits: 10 })
    expect(s.percentage).toBe(13)
    expect(s.expectedPercentage).toBe(25)
    expect(s.status).toEqual({ text: '10 sayfa geride', tone: 'warning' })
    expect(s.end).toBe('24.02.2027')
    expect(s.weeksLeft).toBe('9 hafta kaldı')
    expect(s.pace).toBe('8,2 sayfa/hafta')
  })
  it('önde, bitmiş, tarihi geçmiş ve tarihsiz kitap', () => {
    expect(bookPlanSummary({ ...base, completedUnits: 30 }).status).toEqual({ text: '10 sayfa önde', tone: 'success' })
    const done = bookPlanSummary({ ...base, completedUnits: 80 })
    expect(done.status).toEqual({ text: 'Tamamlandı', tone: 'success' })
    expect(done.pace).toBeNull()
    const late = bookPlanSummary({ ...base, targetEndDate: '2026-12-20', completedUnits: 30 })
    expect(late.status).toEqual({ text: 'Bitiş tarihi geçti', tone: 'destructive' })
    expect(late.pace).toBeNull()
    const none = bookPlanSummary({ ...base, targetEndDate: null, completedUnits: 30 })
    expect(none.status).toEqual({ text: 'Bitiş tarihi yok', tone: 'neutral' })
    expect(none.end).toBeNull()
  })
})

describe('BookPlanStrip', () => {
  it('yüzde, bitiş ve gereken tempoyu yazar', () => {
    const html = renderToStaticMarkup(<BookPlanStrip title="Kondisyon" {...base} completedUnits={10} />)
    for (const t of ['%13', '10 sayfa geride', '24.02.2027', '8,2 sayfa/hafta', '10 / 80 sayfa', 'plana göre bugün %25']) expect(html).toContain(t)
  })
  it('kitap sayfasında, ödev planlamada ve Kitaplar listesinde var', () => {
    expect(readFileSync(`${STUDENT}/books/[bookId]/page.tsx`, 'utf8')).toContain('<BookPlanStrip')
    expect(readFileSync(`${STUDENT}/homework/new/book-row.tsx`, 'utf8')).toContain('<BookPlanInline')
    expect(readFileSync(`${STUDENT}/page.tsx`, 'utf8')).toContain('<BookPlanLine')
  })
})

describe('"sf. 94" hangi fasikülde (26.12.2026)', () => {
  it('parça adı bölümün önüne yazılır', () => {
    expect(sectionWithPart({ title: 'EBOB - EKOK', book_parts: { title: '2.Fasikül' } })).toBe('2.Fasikül | EBOB - EKOK')
    expect(sectionWithPart({ title: 'EBOB - EKOK', book_parts: [{ title: '2.Fasikül' }] })).toBe('2.Fasikül | EBOB - EKOK')
    expect(sectionWithPart({ title: 'Kümeler', book_parts: null })).toBe('Kümeler')
    expect(sectionWithPart(null)).toBeNull()
  })
  it('yayımlanan plan penceresi, plan mesajı ve açık ödevler parça adını okur', () => {
    for (const f of [`${STUDENT}/page.tsx`, 'lib/plan-message.ts', 'lib/open-homework.ts']) {
      const src = readFileSync(f, 'utf8')
      expect(src, f).toMatch(/book_sections\(title[^)]*book_parts\(title\)/)
      expect(src, f).toContain('sectionWithPart(')
    }
  })
})

it('yayımlanmamış ödevin metni kopyalanınca öğretmen uyarılır', () => {
  expect(readFileSync(`${STUDENT}/homework/new/homework-builder.tsx`, 'utf8')).toContain('Ödev henüz yayımlanmadı')
})
