import { describe, expect, it } from 'vitest'
import { landingArea, rolesInWorkspace } from '../src/active-workspace'

// Web kök sayfası ve mobil yönlendirme aynı kuralı kullanır.
describe('landingArea', () => {
  it.each([
    [['owner'], 'teacher'],
    [['teacher'], 'teacher'],
    [['parent', 'teacher'], 'teacher'],
    [['student'], 'student'],
    [['parent'], 'parent'],
    [['parent', 'student'], 'parent'],
    [[], null],
    [['bilinmeyen'], null],
  ])('%j → %s', (roles, expected) => {
    expect(landingArea(roles)).toBe(expected)
  })

  it('yalnız aktif alandaki roller sayılır', () => {
    const m = [
      { workspaceId: 'a', role: 'teacher' },
      { workspaceId: 'b', role: 'parent' },
    ]
    expect(landingArea(rolesInWorkspace(m, 'b'))).toBe('parent')
    expect(landingArea(rolesInWorkspace(m, null))).toBeNull()
  })
})
