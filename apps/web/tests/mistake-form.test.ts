import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { MistakeForm } from '@/components/mistakes/mistake-form'

// HATA EKLE (web-ux-plan O8): önce fotoğraf, ders ve neden; kalanı kapalı.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }))
vi.mock('@/components/mistakes/actions', () => ({}))

it('ayrıntılar kapalı gelir', () => {
  const out = renderToStaticMarkup(
    createElement(MistakeForm, {
      role: 'student', workspaceId: 'w', studentId: 's', examTags: ['TYT'],
      options: { subjects: [{ id: 'd1', name: 'Fizik', topics: [] }], books: [] },
    } as unknown as Parameters<typeof MistakeForm>[0])
  )
  const more = out.indexOf('<details')
  expect(more).toBeGreaterThan(0)
  for (const first of ['Soru fotoğrafı', 'Ders', 'Neden yanlış yaptın?']) expect(out.indexOf(first)).toBeLessThan(more)
  expect(out.indexOf('Soru fotoğrafı')).toBeLessThan(out.indexOf('mf-subject'))
  for (const later of ['Ayrıntı ekle', 'Kaynak', 'Sayfa / soru', 'Çözüm fotoğrafı', 'Doğru cevap', 'Çözüm notu']) expect(out.indexOf(later)).toBeGreaterThan(more)
})
