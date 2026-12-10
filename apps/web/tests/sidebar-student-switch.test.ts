import { describe, expect, it } from 'vitest'
import { switchTarget } from '@/components/shared/sidebar-student-switch'

// Revize 3.0.2 G4: öğrenci değişince açık ekran (ve sorgusu) korunur; kayda
// ait alt sayfada ekranın köküne düşülür.
describe('menüden öğrenci geçişi', () => {
  const a = 'aaaaaaaa-0000-4000-8000-000000000001'
  const b = 'bbbbbbbb-0000-4000-8000-000000000002'
  it('ekran ve sorgu korunur', () => {
    expect(switchTarget(`/teacher/students/${a}/goals`, '?view=all', a, b)).toBe(`/teacher/students/${b}/goals?view=all`)
    expect(switchTarget(`/teacher/students/${a}`, '?sekme=kitaplar', a, b)).toBe(`/teacher/students/${b}?sekme=kitaplar`)
    expect(switchTarget(`/teacher/students/${a}/homework/new`, '', a, b)).toBe(`/teacher/students/${b}/homework/new`)
    expect(switchTarget(`/teacher/students/${a}/sinavlar`, '', a, b)).toBe(`/teacher/students/${b}/sinavlar`)
  })
  it('kayda ait alt sayfada ekranın köküne ya da Genel Bakış\'a düşülür', () => {
    expect(switchTarget(`/teacher/students/${a}/books/x1`, '?from=kaynak-plani', a, b)).toBe(`/teacher/students/${b}`)
    expect(switchTarget(`/teacher/students/${a}/goals/abc`, '?q=1', a, b)).toBe(`/teacher/students/${b}/goals`)
  })
})
