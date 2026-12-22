import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { summarizeWork } from '@iz/shared/work-summary'
import { HomeworkBatchRow } from '@/components/shared/homework-batch-row'

// "0/24 TAMAMLANDI" YALAN DEĞİLDİ AMA YANLIŞ ANLATIYORDU (web-ux-plan §2.0,
// V1): 5 sayfa onay beklerken veli çocuğunun hiçbir şey yapmadığını sanıyordu.

const TODAY = new Date('2026-12-23T09:00:00+03:00')
beforeEach(() => void vi.useFakeTimers({ now: TODAY }))
afterEach(() => void vi.useRealTimers())

const work = (dueDate: string, counts: Record<string, number>) =>
  summarizeWork(
    Object.entries(counts).flatMap(([status, n]) => Array.from({ length: n }, () => ({ status, dueDate, trackingMode: 'page' })))
  )
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')
const row = (props: Partial<Parameters<typeof HomeworkBatchRow>[0]>) =>
  renderToStaticMarkup(
    h(HomeworkBatchRow, {
      title: 'Biyoloji',
      dueDate: '2026-12-19',
      summary: work('2026-12-19', { pending_approval: 5, pending: 19 }),
      ...props,
    })
  )

describe('ödev satırı', () => {
  it('üç rolün ortak cümlesini kurar; onay bekleyen pay çubukta görünür', () => {
    const html = row({})
    expect(text(html)).toContain("24 sayfanın 5'i gönderildi, onay bekliyor. 19 sayfa gecikti.")
    expect(text(html)).not.toContain('0 /24')
    expect(html).toContain('aria-valuetext="%0 tamamlandı, %21 onay bekliyor"')
  })

  it('durum rozeti: süresi geçen, biten', () => {
    expect(text(row({}))).toContain('Süresi geçti')
    const done = row({ summary: work('2026-12-19', { completed: 4 }) })
    expect(text(done)).toContain('Tamamlandı')
    expect(text(done)).toContain('4 sayfanın hepsi tamamlandı.')
  })

  it('aktif yükten çıkarılmış ödevde özet verilmez; çubuk ve cümle çizilmez', () => {
    const html = row({ summary: undefined })
    expect(html).not.toContain('progressbar')
    expect(text(html)).not.toContain('Tamamlandı')
  })
})
