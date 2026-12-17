import { describe, expect, it } from 'vitest'
import { courseLayout, interleaveColumns, type LayoutCourse } from '@iz/shared/academic-tasks'

// Revize 3.2 S1/S2: iki sütun, öğrenciye özel; Dersler ve Kaynak Planı
// AYNI fonksiyonla dizer.
const c = (name: string, over: Partial<LayoutCourse> = {}): LayoutCourse => ({ scopeId: name, name, levelExam: null, ...over })
const names = (cols: { left: LayoutCourse[]; right: LayoutCourse[] }) => ({ left: cols.left.map(x => x.name), right: cols.right.map(x => x.name) })

describe('başlangıç düzeni (öğretmen dokunmadı)', () => {
  it('TYT solda, AYT sağda, Matematik en üstte, kalanı alfabetik', () => {
    const r = courseLayout([c('TYT Türkçe'), c('AYT Fizik'), c('TYT Matematik'), c('AYT Matematik'), c('AYT Kimya'), c('TYT Fizik')])
    expect(names(r)).toEqual({ left: ['TYT Matematik', 'TYT Fizik', 'TYT Türkçe'], right: ['AYT Matematik', 'AYT Fizik', 'AYT Kimya'] })
  })

  it('TYT/AYT ayrımı olmayan öğrencide bugünkü düzen (sırayla iki sütuna)', () => {
    const r = courseLayout([c('Kimya'), c('Biyoloji'), c('Fizik')])
    expect(names(r)).toEqual({ left: ['Biyoloji', 'Kimya'], right: ['Fizik'] })
  })
})

describe('öğretmenin düzeni', () => {
  it('belgedeki örnek: AYT sola, TYT-AYT sağa konabilir; sütun boyları farklı olabilir', () => {
    const r = courseLayout([
      c('TYT Matematik', { layoutCol: 0, layoutPos: 0 }),
      c('AYT Fizik', { layoutCol: 0, layoutPos: 1 }),
      c('TYT Türkçe', { layoutCol: 0, layoutPos: 2 }),
      c('AYT Matematik', { layoutCol: 1, layoutPos: 0 }),
      c('TYT-AYT Geometri', { layoutCol: 1, layoutPos: 1 }),
    ])
    expect(names(r)).toEqual({ left: ['TYT Matematik', 'AYT Fizik', 'TYT Türkçe'], right: ['AYT Matematik', 'TYT-AYT Geometri'] })
  })

  it('bütün dersler tek sütunda: kabul edilir, öbür sütun boş kalır', () => {
    const r = courseLayout([c('AYT Fizik', { layoutCol: 0, layoutPos: 1 }), c('TYT Fizik', { layoutCol: 0, layoutPos: 0 })])
    expect(names(r)).toEqual({ left: ['TYT Fizik', 'AYT Fizik'], right: [] })
  })

  it('yeni eklenen ders kısa sütunun sonuna; var olan düzen bozulmaz', () => {
    const r = courseLayout([
      c('A', { layoutCol: 0, layoutPos: 0 }),
      c('B', { layoutCol: 0, layoutPos: 1 }),
      c('C', { layoutCol: 1, layoutPos: 0 }),
      c('Yeni Ders'),
    ])
    expect(names(r)).toEqual({ left: ['A', 'B'], right: ['C', 'Yeni Ders'] })
  })
})

it('telefon: bir soldan, bir sağdan', () => {
  expect(interleaveColumns({ left: [1, 3, 5], right: [2, 4] })).toEqual([1, 2, 3, 4, 5])
})
