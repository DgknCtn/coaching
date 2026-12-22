import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { FollowUpList } from '@/app/(dashboard)/teacher/follow-up-list'
import { StudentUpdates } from '@/app/(dashboard)/teacher/student-updates'

vi.mock('@/app/(dashboard)/teacher/actions', () => ({ markDayNoteSeenAction: async () => ({}) }))

// `Section variant="card"` iç boşluk vermez; satır kendi boşluğunu taşımalı (C10).
const cards = [
  ['Takip Gerekenler', createElement(FollowUpList, {
    students: [{ id: 's1', name: 'Örnek Öğrenci', silenceLabel: '5 gündür çalışma hareketi yok', facts: ['Son teslim: 17 Ara'] }],
  })],
  ['Öğrenci Güncellemeleri', createElement(StudentUpdates, {
    updates: [{ id: 'n1', studentId: 's1', studentName: 'Örnek Öğrenci', when: 'Salı 20:14', text: 'Bugün biyolojiye baktım.', seen: false }],
  })],
] as const

describe.each(cards)('%s satırı', (_, card) => {
  const html = renderToStaticMarkup(card)
  const row = html.match(/<li class="([^"]*)"/)?.[1]
  it('kart kenarlığına yapışmaz', () => {
    expect(row).toMatch(/(^| )(px|pl)-[1-9]/)
    expect(row).toMatch(/(^| )(px|pr)-[1-9]/)
  })
  it('telefonda yazı satırı kaplar, düğme altına iner', () => {
    expect(row).toContain('flex-wrap')
    expect(html).toContain('max-sm:basis-[')
  })
})
