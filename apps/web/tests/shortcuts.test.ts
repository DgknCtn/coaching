import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { GO_SHORTCUTS, isTypingTarget, newHomeworkHref, resolveShortcut } from '@/lib/shortcuts'

// §6.8 klavye kısayolları.
const ID = '3f2c1b4a-1111-4222-8333-444455556666'

describe('klavye kısayolları', () => {
  it('"g" bekler, ardından harf sayfaya gider', () => {
    expect(resolveShortcut('g', false, '/teacher')).toEqual({ kind: 'pending' })
    expect(resolveShortcut('f', true, '/teacher')).toEqual({ kind: 'go', href: '/teacher/finans' })
    expect(resolveShortcut('g', true, '/teacher')).toEqual({ kind: 'go', href: '/teacher/gorusmeler' })
  })

  it('"g" olmadan harf bir şey yapmaz; tanımsız ikinci harf de', () => {
    expect(resolveShortcut('f', false, '/teacher')).toBeNull()
    expect(resolveShortcut('z', true, '/teacher')).toBeNull()
  })

  it('"?" listeyi açar', () => {
    expect(resolveShortcut('?', false, '/teacher')).toEqual({ kind: 'help' })
  })

  it('"n" yalnız öğrenci sayfasında ödev planlamasını açar', () => {
    expect(resolveShortcut('n', false, `/teacher/students/${ID}/sinavlar`)).toEqual({
      kind: 'go',
      href: `/teacher/students/${ID}/homework/new`,
    })
    expect(resolveShortcut('n', false, '/teacher/students')).toBeNull()
    expect(newHomeworkHref('/teacher/students/new')).toBeNull()
  })

  it('yazı alanında çalışmaz, onay kutusunda çalışır', () => {
    expect(isTypingTarget({ tagName: 'INPUT', type: 'text' })).toBe(true)
    expect(isTypingTarget({ tagName: 'INPUT' })).toBe(true)
    expect(isTypingTarget({ tagName: 'TEXTAREA' })).toBe(true)
    expect(isTypingTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true)
    expect(isTypingTarget({ tagName: 'INPUT', type: 'checkbox' })).toBe(false)
    expect(isTypingTarget({ tagName: 'BUTTON' })).toBe(false)
    expect(isTypingTarget(null)).toBe(false)
  })

  it('harfler tekil ve her hedef gerçek bir sayfa', () => {
    expect(new Set(GO_SHORTCUTS.map(s => s.key)).size).toBe(GO_SHORTCUTS.length)
    for (const s of GO_SHORTCUTS) {
      const dir = join(process.cwd(), 'app/(dashboard)', s.href)
      expect(existsSync(join(dir, 'page.tsx')), s.href).toBe(true)
    }
    expect(existsSync(join(process.cwd(), 'app/(dashboard)/teacher/students/[studentId]/homework/new/page.tsx'))).toBe(true)
  })
})
