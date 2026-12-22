import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

// TANITIM DEMOSU ÜRÜNÜN CÜMLESİNİ KURAR. Teslim günü "21 Aralık 2026" diye
// yazıyla tutulduğu için gecikme ayın bazı günlerinde yanlış çıkıyordu:
// "21 Aralık…" metin olarak "2026-12-23"ten büyüktür.

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')
async function demos(now: string) {
  vi.useFakeTimers({ now: new Date(now) })
  vi.resetModules()
  const { ParentDemo } = await import('@/components/marketing/demo/parent-demo')
  const { StudentDemo } = await import('@/components/marketing/demo/student-demo')
  return { parent: text(renderToStaticMarkup(h(ParentDemo))), student: text(renderToStaticMarkup(h(StudentDemo))) }
}
afterEach(() => void vi.useRealTimers())

describe('demo ödevleri', () => {
  it.each(['2026-12-23T09:00:00+03:00', '2026-12-07T09:00:00+03:00', '2027-01-02T09:00:00+03:00'])(
    'gecikme her gün doğru: %s',
    async now => {
      const { parent, student } = await demos(now)
      expect(parent).toContain("5 testin 2'si tamamlandı. 3 test gecikti.")
      expect(parent).toContain('4 testin hepsi tamamlandı.')
      expect(parent).toContain('3 test yapılacak.')
      expect(student).toContain("5 testin 2'si tamamlandı. 3 test gecikti.")
      expect(student).toContain('3 testin hepsi gecikti.')
      expect(student).toContain("4 testin 1'i tamamlandı. 3 test yapılacak.")
    }
  )
})
