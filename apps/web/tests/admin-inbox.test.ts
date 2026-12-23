import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { adminInbox, ticketWait, uncoveredAttention, urgentFirst, type InboxSources } from '@iz/shared/admin/inbox'
import type { Revenue } from '@iz/shared/admin/types'

// YAPILACAKLAR (Genel Bakış, web ve mobil): sayı değil ad; en acil üstte.
const now = Date.parse('2026-12-23T12:00:00Z')
const at = (hours: number) => new Date(now + hours * 3_600_000).toISOString()
const revenue: Revenue = { monthly: [], active_licenses: 0, licensed_students: 0, expiring: [], failed: [], pending: [] }
const none: InboxSources = { revenue, tickets: [], deletions: [], submissions: [] }
const ticket = (id: string, status: string, hours: number) => ({
  ticket_id: id, workspace_name: 'Alan A', subject: `Konu ${id}`, status, last_message_at: at(hours),
})

describe('ticketWait', () => {
  it('yalnız sıra bizdeyken bekleme sayılır', () => {
    expect(ticketWait(ticket('1', 'open', -72), now)).toEqual({ ours: true, days: 3 })
    expect(ticketWait(ticket('1', 'answered', -72), now)).toEqual({ ours: false, days: 3 })
    expect(ticketWait(ticket('1', 'closed', -72), now).ours).toBe(false)
  })
})

describe('adminInbox', () => {
  it('iş yoksa boş', () => expect(adminInbox(none, now)).toEqual([]))

  it('yanıt bekleyen talep: en eski üstte, yanıtlanmış olan yok', () => {
    const items = adminInbox({ ...none, tickets: [ticket('yeni', 'open', -1), ticket('eski', 'open', -72), ticket('bizden', 'answered', -99)] }, now)
    expect(items.map(i => i.title)).toEqual(['Konu eski', 'Konu yeni'])
    expect(items[0]).toMatchObject({ tone: 'destructive', detail: 'Alan A · 3 gündür yanıt bekliyor' })
    expect(items[1]).toMatchObject({ tone: 'warning', detail: 'Alan A · bugün yazdı' })
  })

  it('bitişler: deneme 7, plan 14 gün kala; uzaktaki yok', () => {
    const e = (id: string, kind: 'trial' | 'license', h: number) => ({ workspace_id: id, workspace_name: id, kind, ends_at: at(h), student_count: 5 })
    const items = adminInbox({ ...none, revenue: { ...revenue, expiring: [e('uzak', 'trial', 24 * 9), e('plan', 'license', 24 * 10), e('yakin', 'trial', 30)] } }, now)
    expect(items.map(i => [i.workspaceId, i.tone, i.detail])).toEqual([
      ['yakin', 'destructive', 'Denemesi 2 gün sonra bitiyor'],
      ['plan', 'warning', 'Planı 10 gün sonra bitiyor'],
    ])
  })

  it('ödeme: ilk saat beklenir; sağlayıcı kaydı yoksa acil', () => {
    const p = (id: string, h: number, has_token: boolean) => ({ order_id: id, workspace_id: id, workspace_name: id, kurus: 100, created_at: at(h), has_token })
    const items = adminInbox({ ...none, revenue: { ...revenue, pending: [p('taze', -0.5, false), p('yarim', -5, true), p('kayip', -5, false)] } }, now)
    expect(items.map(i => [i.workspaceId, i.tone])).toEqual([['kayip', 'destructive'], ['yarim', 'warning']])
  })

  it('silme talebi vadesi gelince; kütüphane önerileri tek satır', () => {
    const d = (id: string, status: 'pending' | 'completed', h: number) => ({
      request_id: id, workspace_id: id, workspace_name: id, scope: 'workspace' as const, requested_by_name: null, status, execute_after: at(h), created_at: at(-800),
    })
    const items = adminInbox({ ...none, deletions: [d('gelen', 'pending', -1), d('bekleyen', 'pending', 50), d('biten', 'completed', -1)], submissions: [{ library_status: 'pending' }, { library_status: 'pending' }, { library_status: 'approved' }] }, now)
    expect(items.map(i => i.target)).toEqual(['uyum', 'kutuphane'])
    expect(items[1].title).toBe('2 kütüphane önerisi karar bekliyor')
  })
})

it('birleşik listede acil olan üstte, sıra korunur', () => {
  const x = (id: string, tone: string) => ({ id, tone })
  expect(urgentFirst([x('a', 'warning'), x('b', 'destructive'), x('c', 'warning'), x('d', 'destructive')]).map(i => i.id)).toEqual(['b', 'd', 'a', 'c'])
})

describe('uncoveredAttention', () => {
  const attention = [
    { tone: 'warning' as const, text: 'talep', target: 'talepler' as const },
    { tone: 'warning' as const, text: 'gelir', target: 'gelir' as const },
    { tone: 'warning' as const, text: 'sınır', target: 'musteriler' as const },
  ]
  it('adıyla listelenen konunun sayısı yinelenmez; kaynak alınamadıysa sayı kalır', () => {
    expect(uncoveredAttention(attention, none).map(a => a.text)).toEqual(['sınır'])
    expect(uncoveredAttention(attention, { ...none, tickets: null }).map(a => a.text)).toEqual(['talep', 'sınır'])
  })
})

describe('yönetim sayfaları hatayı "kayıt yok" diye göstermez', () => {
  const root = join(__dirname, '../app/admin')
  const pages = (readdirSync(root, { recursive: true }) as string[]).filter(f => f.endsWith('page.tsx'))
  it.each(pages)('%s: rpc sonucu hatası atılmadan okunur', f => {
    const src = readFileSync(join(root, f), 'utf8')
    if (!/\.rpc\(/.test(src)) return
    // `{ data: x }` ile alınan sonuçta hata sessizce kaybolur.
    const dropped = [...src.matchAll(/\{\s*data(?::\s*\w+)?\s*\}\s*(?=,|\]|=\s*await\s+supabase\s*\.?\s*rpc|\s*=\s*await\s+supabase\.rpc)/g)]
    expect(dropped.map(m => m[0])).toEqual([])
  })
})
