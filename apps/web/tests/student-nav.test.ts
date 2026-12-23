import { describe, expect, it } from 'vitest'
import { isNavActive, studentNav } from '@/components/nav-config'

// ÖĞRENCİ MENÜSÜ 4 BAŞLIK (web-ux-plan §2.5): Haftam açılış ekranı.
const active = (path: string) => studentNav.filter(i => isNavActive(i, path)).map(i => i.label)

describe('Öğrenci menüsü', () => {
  it('dört başlık, mobille aynı sırada', () => {
    expect(studentNav.map(i => i.label)).toEqual(['Haftam', 'Hata Defterim', 'Soru Takibim', 'Kitaplar ve konular'])
  })
  it('her öğrenci sayfasında tek başlık açık görünür', () => {
    expect(active('/student/haftam')).toEqual(['Haftam'])
    expect(active('/student/hata-defteri/yeni')).toEqual(['Hata Defterim'])
    for (const p of ['/student/kitaplar', '/student/books/b1', '/student/curriculum', '/student/review']) expect(active(p)).toEqual(['Kitaplar ve konular'])
  })
})
