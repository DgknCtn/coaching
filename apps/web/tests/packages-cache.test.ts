import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
// Önbelleğe yalnız fırlatmayan sonuç yazılır (unstable_cache davranışı).
const cached = vi.hoisted(() => ({ writes: [] as unknown[] }))
vi.mock('next/cache', () => ({
  unstable_cache: (fn: () => Promise<unknown>) => async () => {
    const v = await fn()
    cached.writes.push(v)
    return v
  },
}))
let res: { data: unknown; error: { code?: string; message?: string } | null }
vi.mock('@/lib/supabase/public', () => ({ createPublicClient: () => ({ from: () => ({ select: async () => res }) }) }))
import { DEFAULT_PACKAGES } from '@iz/shared/license-packages'
import { loadPackages } from '@/lib/billing/packages'

describe('paket fiyatının önbelleği', () => {
  beforeEach(() => {
    cached.writes = []
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  it('geçici hatada varsayılan fiyat önbelleğe YAZILMAZ', async () => {
    res = { data: null, error: { code: '57014', message: 'timeout' } }
    expect(await loadPackages()).toEqual(DEFAULT_PACKAGES)
    expect(cached.writes).toEqual([])
  })
  it('gerçek fiyat ve "tablo yok" yazılır', async () => {
    res = { data: [5, 10, 20].map(n => ({ student_limit: n, monthly_kurus: n * 100, yearly_kurus: n * 1000 })), error: null }
    expect((await loadPackages())?.[0]).toMatchObject({ studentLimit: 5, monthlyKurus: 500 })
    res = { data: null, error: { code: 'PGRST205' } }
    expect(await loadPackages()).toBeNull()
    expect(cached.writes).toHaveLength(2)
  })
})
