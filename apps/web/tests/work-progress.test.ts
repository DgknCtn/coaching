import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { summarizeWork } from '@iz/shared/work-summary'
import { WorkProgress } from '@/components/shared/work-progress'

// ORTAK CÜMLE VE İKİ TONLU ÇUBUK (web-ux-plan §2.0). Öğretmen, öğrenci ve
// veli ekranı bu bileşeni çizer; onay bekleyen iş hiçbirinde "0" görünmez.

const now = new Date('2026-12-23T09:00:00Z')
const work = (approved: number, submitted: number, pending: number, dueDate = '2026-12-19') =>
  summarizeWork(
    [
      ...Array(approved).fill('completed'),
      ...Array(submitted).fill('pending_approval'),
      ...Array(pending).fill('pending'),
    ].map(status => ({ status, dueDate, trackingMode: 'page' })),
    now
  )
const html = (summary: ReturnType<typeof work>) =>
  renderToStaticMarkup(createElement(WorkProgress, { summary, label: 'Biyoloji' }))

describe('WorkProgress', () => {
  it('§2.0 örneği: cümle ve çubuk aynı şeyi söyler', () => {
    const out = html(work(0, 5, 19))
    expect(out).toContain('24 sayfanın 5&#x27;i gönderildi, onay bekliyor. 19 sayfa gecikti.')
    // Tamamlanma yalnız onaylananı sayar; gönderilen pay açık tonda.
    expect(out).toContain('aria-valuenow="0"')
    expect(out).toContain('aria-valuetext="%0 tamamlandı, %21 onay bekliyor"')
    expect(out).toContain('width:21%')
  })

  it('onay bekleyen yoksa ikinci ton çizilmez', () => {
    const out = html(work(12, 0, 12))
    expect(out).toContain('width:50%')
    expect(out).not.toContain('onay bekliyor')
  })

  it('verilmiş iş yoksa hiçbir şey çizmez', () => {
    expect(html(work(0, 0, 0))).toBe('')
  })
})
