import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))
import { loadPurchaseOwner } from '@/lib/billing/owner'
import { TRIAL_STUDENT_LIMIT } from '@/lib/plans'
import { readRepo } from './helpers/repo'

// Süresi biten alanda RLS workspace_members satırlarını gizler; sahip yalnız
// get_workspace_access_state'ten bulunur.
const db = (access: { workspace_id: string; role: string; workspace_name: string }[]) =>
  ({
    auth: { getUser: async () => ({ data: { user: { id: 'u' } } }) },
    rpc: async () => ({ data: access }),
    from: () => ({
      select: () => ({
        eq: () => ({ single: async () => ({ data: { full_name: 'Ad', email: null, default_workspace_id: 'w1', workspace_members: [] } }) }),
      }),
    }),
  }) as never

describe('satın alan sahip', () => {
  it('üyelik satırları gizliyken de bulunur', async () => {
    const rows = [
      { workspace_id: 'w1', role: 'teacher', workspace_name: 'Alan' },
      { workspace_id: 'w1', role: 'owner', workspace_name: 'Alan' },
    ]
    expect(await loadPurchaseOwner(db(rows))).toMatchObject({ workspaceId: 'w1', workspaceName: 'Alan' })
  })
  it('sahip olmayan satın alamaz', async () => {
    expect(await loadPurchaseOwner(db([{ workspace_id: 'w1', role: 'teacher', workspace_name: 'Alan' }]))).toBeNull()
  })
})

it('deneme sınırı veritabanında ve sitede aynı', () => {
  expect(readRepo('supabase/migrations/204_packages_and_store_subscriptions.sql')).toContain(`NEW.student_limit := ${TRIAL_STUDENT_LIMIT};`)
})
