import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { FOCUS_ASK_MINUTES, focusMinutes, focusReport, focusStart, focusWork, formatFocusClock, formatFocusMinutes, looksForgotten, recordFocusSession } from '../src/focus'

describe('odak zamanlayıcısı', () => {
  it('dakikaya yuvarlar; 1 dakikanın altı ve 180 üstü', () => {
    expect(focusMinutes(0, 59_000)).toBe(0)
    expect(focusMinutes(0, 25 * 60_000 + 30_000)).toBe(25)
    expect(focusMinutes(0, 300 * 60_000)).toBe(180)
  })
  it('okunur süre', () => {
    expect(formatFocusMinutes(40)).toBe('40 dk')
    expect(formatFocusMinutes(60)).toBe('1 sa')
    expect(formatFocusMinutes(75)).toBe('1 sa 15 dk')
  })
})

describe('sayaç bir işe bağlanır', () => {
  it('kart, okunur ad ve ayrıntıya çevrilir; boş parçalar yazılmaz, uzun ad kesilir', () => {
    expect(focusWork(' TYT Matematik ', ['Üslü Sayılar', '', null, 'Test 1-4'])).toEqual({ title: 'TYT Matematik', detail: 'Üslü Sayılar · Test 1-4' })
    expect(focusWork('Paragraf', [])).toEqual({ title: 'Paragraf', detail: null })
    expect(focusWork('a'.repeat(300), ['b'.repeat(300)])).toEqual({ title: 'a'.repeat(120), detail: 'b'.repeat(160) })
  })

  it('açık unutulmuş sayaç sorulur, olağan oturum sorulmaz', () => {
    expect(looksForgotten(0, FOCUS_ASK_MINUTES * 60_000)).toBe(false)
    expect(looksForgotten(0, (FOCUS_ASK_MINUTES + 1) * 60_000)).toBe(true)
  })
})

describe('koçun gördüğü döküm', () => {
  const rows = [
    // 23 Aralık 00:30 İstanbul = 22 Aralık 21:30 UTC
    { id: '1', started_at: '2026-12-22T21:30:00Z', minutes: 40, work_title: 'TYT Matematik', work_detail: 'Test 1' },
    { id: '2', started_at: '2026-12-22T10:00:00Z', minutes: 20, work_title: 'TYT Matematik', work_detail: 'Test 2' },
    { id: '3', started_at: '2026-12-21T10:00:00Z', minutes: 15, work_title: null, work_detail: null },
  ]
  it('gün İstanbul saatiyle; boş gün 0 ile yer alır', () => {
    const r = focusReport(rows, '2026-12-23', 4)
    expect(r.days).toEqual([
      { date: '2026-12-20', minutes: 0 },
      { date: '2026-12-21', minutes: 15 },
      { date: '2026-12-22', minutes: 20 },
      { date: '2026-12-23', minutes: 40 },
    ])
    expect(r).toMatchObject({ minutes: 75, sessions: 3, activeDays: 3 })
  })
  it('işler toplam süreye göre; işi olmayan süre "Serbest çalışma"', () => {
    expect(focusReport(rows, '2026-12-23', 4).works).toEqual([
      { title: 'TYT Matematik', minutes: 60, sessions: 2 },
      { title: 'Serbest çalışma', minutes: 15, sessions: 1 },
    ])
  })
  it('pencerenin dışındaki kayıt sayılmaz', () => {
    expect(focusReport(rows, '2026-12-23', 1)).toMatchObject({ minutes: 40, sessions: 1 })
  })
})

describe('kayıt', () => {
  const fake = (errors: ({ code: string; message: string } | null)[]) => {
    const sent: Record<string, unknown>[] = []
    const db = { from: () => ({ insert: async (row: Record<string, unknown>) => (sent.push(row), { error: errors.shift() ?? null }) }) }
    return { db: db as unknown as SupabaseClient, sent }
  }
  const ctx = { studentId: 's', workspaceId: 'w' }
  const input = { id: '00000000-0000-4000-8000-000000000001', startedAt: '2026-12-23T10:00:00Z', minutes: 30, work: { title: 'Kitap', detail: 'Test 1' } }

  it('işi ve istemcinin kimliğini yazar', async () => {
    const { db, sent } = fake([null])
    expect(await recordFocusSession(db, ctx, input)).toEqual({ success: true })
    expect(sent[0]).toMatchObject({ id: input.id, work_title: 'Kitap', work_detail: 'Test 1' })
  })
  it('202 uygulanmadıysa süre yine kaydedilir, yalnız iş adı düşer', async () => {
    const { db, sent } = fake([{ code: 'PGRST204', message: "Could not find the 'work_title' column" }, null])
    expect(await recordFocusSession(db, ctx, input)).toEqual({ success: true })
    expect(sent[1]).not.toHaveProperty('work_title')
    expect(sent[1]).toMatchObject({ minutes: 30 })
  })
  it('aynı kayıt ikinci kez gelirse başarı sayılır, süre iki kez yazılmaz', async () => {
    const { db, sent } = fake([{ code: '23505', message: 'duplicate key' }])
    expect(await recordFocusSession(db, ctx, input)).toEqual({ success: true })
    expect(sent).toHaveLength(1)
  })
  it('başka hata gizlenmez', async () => {
    const { db } = fake([{ code: '42501', message: 'permission denied' }])
    expect((await recordFocusSession(db, ctx, input)).error).toBeTruthy()
  })
})

describe('sayaç yüzü ve başlangıç', () => {
  it('bir saatten önce dakika:saniye, sonra saatli', () => {
    expect(formatFocusClock(425_000)).toBe('07:05')
    expect(formatFocusClock(3_729_000)).toBe('1:02:09')
    expect(formatFocusClock(-5)).toBe('00:00')
  })
  it('bir günden eski başlangıç, yazılan dakikaya göre bugüne çekilir', () => {
    const now = 100 * 3_600_000
    expect(focusStart(now - 3_600_000, now, 60)).toBe(now - 3_600_000)
    expect(focusStart(0, now, 50)).toBe(now - 50 * 60_000)
  })
})
