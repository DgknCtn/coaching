import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ABANDON_REASON, abandonTokenlessOrders } from '@/lib/billing/abandon'

// P0-3: belirteçsiz (ödeme sayfasına hiç ulaşmamış) 24 saatlik siparişler
// kapanır; belirteci olan bekleyen siparişe dokunulmaz.
describe('belirteçsiz sipariş kapatma', () => {
  it('yalnız pending + belirteçsiz + 24 saatten eski; gerekçe yazılır', async () => {
    const calls: [string, ...unknown[]][] = []
    const q: Record<string, (...a: unknown[]) => unknown> = {}
    for (const m of ['update', 'eq', 'is', 'lt']) q[m] = (...a: unknown[]) => (calls.push([m, ...a]), q)
    q.select = () => Promise.resolve({ data: [{ id: 'a' }, { id: 'b' }], error: null })
    const db = { from: vi.fn(() => q) } as unknown as SupabaseClient
    const now = new Date('2026-12-05T12:00:00Z')
    expect(await abandonTokenlessOrders(db, now)).toEqual({ cancelled: 2 })
    expect(calls).toContainEqual(['update', expect.objectContaining({ status: 'cancelled', failure_reason: ABANDON_REASON })])
    expect(calls).toContainEqual(['eq', 'status', 'pending'])
    expect(calls).toContainEqual(['is', 'provider_token', null])
    expect(calls).toContainEqual(['lt', 'created_at', '2026-12-04T12:00:00.000Z'])
  })
})
