import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createMistake, deleteMistake, logQuestions } from '../src/services/student-mistakes'

// Hata Defteri servisi (161): fotoğraf yalnız öğrencinin kendi klasöründen;
// silmede fotoğraflar da depodan kalkar; soru kaydı en az bir soru ister.

const WS = '11111111-1111-4111-8111-111111111111'
const ST = '22222222-2222-4222-8222-222222222222'
const OTHER = '33333333-3333-4333-8333-333333333333'
const PHOTO = '44444444-4444-4444-8444-444444444444'
const ctx = { workspaceId: WS, studentId: ST }

function db(row: unknown = { question_photo_path: `${WS}/${ST}/${PHOTO}.jpg`, solution_photo_path: null }) {
  const insert = vi.fn(() => ({ select: () => ({ single: () => Promise.resolve({ data: { id: 'm1' }, error: null }) }) }))
  const remove = vi.fn().mockResolvedValue({ error: null })
  const chain: Record<string, unknown> = {}
  Object.assign(chain, {
    insert,
    select: () => chain,
    eq: () => chain,
    maybeSingle: () => Promise.resolve({ data: row }),
    delete: () => ({ eq: () => ({ eq: () => Promise.resolve({ error: null }) }) }),
  })
  const client = { from: () => chain, storage: { from: () => ({ remove }) } } as unknown as SupabaseClient
  return { client, insert, remove }
}

const base = { examTag: 'TYT', subjectText: 'Matematik', reason: 'islem_hatasi' as const }

describe('createMistake', () => {
  it('başka öğrencinin klasöründeki fotoğraf bağlanamaz', async () => {
    const d = db()
    const r = await createMistake(d.client, ctx, { ...base, questionPhotoPath: `${WS}/${OTHER}/${PHOTO}.jpg` })
    expect(r).toEqual({ error: 'Fotoğraf yüklenemedi; yeniden dene.' })
    expect(d.insert).not.toHaveBeenCalled()
  })
  it('kendi klasöründeki fotoğrafla kaydeder; öğrenci ve rol sunucudan', async () => {
    const d = db()
    expect(await createMistake(d.client, ctx, { ...base, questionPhotoPath: `${WS}/${ST}/${PHOTO}.jpg` })).toEqual({ id: 'm1' })
    expect(d.insert).toHaveBeenCalledWith(expect.objectContaining({ student_id: ST, workspace_id: WS, created_by_role: 'student' }))
  })
  it('ders olmadan kaydetmez', async () => {
    const d = db()
    expect((await createMistake(d.client, ctx, { examTag: 'TYT', reason: 'islem_hatasi' })).error).toBe('Ders seçilmedi.')
  })
})

describe('deleteMistake', () => {
  it('fotoğrafları depodan da siler', async () => {
    const d = db()
    expect(await deleteMistake(d.client, ctx, PHOTO)).toEqual({})
    expect(d.remove).toHaveBeenCalledWith([`${WS}/${ST}/${PHOTO}.jpg`])
  })
  it('bulunamayan kayıt', async () => {
    const d = db(null)
    expect(await deleteMistake(d.client, ctx, PHOTO)).toEqual({ error: 'Kayıt bulunamadı.' })
  })
})

it('soru kaydı en az bir soru ister', async () => {
  const d = db()
  const r = await logQuestions(d.client, ctx, { logDate: '2026-12-01', examTag: 'TYT', subjectText: 'Mat', correct: 0, wrong: 0, blank: 0 })
  expect(r.error).toBe('En az bir soru girilmeli.')
})
