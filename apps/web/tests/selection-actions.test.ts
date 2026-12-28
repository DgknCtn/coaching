import { describe, expect, it } from 'vitest'
import { selectionActions, selectionSummary, unitsForAction, type SelectionAction } from '@/lib/bulk-actions'
import { parkur } from './helpers/parkur'
import type { HomeworkTestState } from '@/lib/homework-status'

const units = (...s: [HomeworkTestState, number][]) =>
  s.flatMap(([state, n]) => Array.from({ length: n }, (_, i) => ({ id: `${state}${i}`, state })))
const names = (u: ReturnType<typeof units>) => selectionActions(u).map(a => a.action)
const primary = (u: ReturnType<typeof units>) => selectionActions(u).find(a => a.primary)?.action

describe('seçim çubuğu: işlem sayfanın durumuna bağlı (Revize 4.0, madde 1)', () => {
  it.each<[HomeworkTestState, SelectionAction[], SelectionAction | undefined]>([
    ['not_assigned', ['assign', 'complete'], 'assign'],
    ['assigned', ['complete', 'assign', 'carry_next', 'release'], 'complete'],
    ['returned', ['complete', 'assign', 'carry_next', 'release'], 'complete'],
    ['overdue', ['assign', 'complete', 'carry_next', 'release'], 'assign'],
    ['pending_approval', ['approve', 'return', 'carry_next'], 'approve'],
    ['completed', ['revert'], undefined],
    ['no_test', [], undefined],
  ])('%s', (state, actions, first) => {
    expect(names(units([state, 2]))).toEqual(actions)
    expect(primary(units([state, 2]))).toBe(first)
  })

  it('129-152 bitmiş: ödeve ekle hiçbir yerde yok, geri al yalnız menüde', () => {
    const [only] = selectionActions(units(['completed', 24]))
    expect(only).toMatchObject({ action: 'revert', count: 24, menuOnly: true })
  })

  it('129-165: 24 bitmiş, 1 süresi geçmiş, 11 kalan', () => {
    const book = parkur(p => (p <= 152 ? 'completed' : p === 153 ? 'overdue' : 'not_assigned'))
    const picked = book.sections.flatMap(s => s.tests).filter(t => t.orderIndex >= 129 && t.orderIndex <= 165)
    expect(picked).toHaveLength(36) // 155 bölüm arası boş sayfa
    const by = Object.fromEntries(selectionActions(picked).map(a => [a.action, a.count]))
    expect(by).toMatchObject({ assign: 12, complete: 12, carry_next: 1, revert: 24 })
    expect(selectionSummary(picked, 'sayfa')).toBe('36 sayfa · 24 bitmiş, 1 süresi geçmiş, 11 kalan')
    expect(unitsForAction('assign', picked)).toHaveLength(12)
  })

  it('2 yeni + 2 ödevde: tek düğme dördünü de ekler (Revize 4.1 D1)', () => {
    const [first] = selectionActions(units(['not_assigned', 2], ['assigned', 2]))
    expect(first).toMatchObject({ action: 'assign', count: 4, primary: true })
  })
  it('hedef ödevde duran çalışma o ödeve yeniden eklenmez', () => {
    expect(selectionActions(units(['assigned', 2]).map(u => ({ ...u, planned: true }))).map(a => a.action)).toEqual(['complete', 'carry_next', 'release'])
  })
  it('bitmiş ve onay bekleyen test ödeve eklenmez', () => {
    expect(unitsForAction('assign', units(['completed', 2], ['pending_approval', 1], ['overdue', 1]))).toHaveLength(1)
  })
  it('sepette duran sayfa ikinci kez eklenemez', () => {
    const planned = units(['not_assigned', 3]).map(u => ({ ...u, planned: true }))
    expect(selectionActions(planned).map(a => a.action)).toEqual(['complete'])
  })

  it('tek durumda özet kısa', () => {
    expect(selectionSummary(units(['completed', 24]), 'sayfa')).toBe('24 sayfa · hepsi bitmiş')
  })
})
