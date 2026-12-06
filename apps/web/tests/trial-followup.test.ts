import { describe, expect, it } from 'vitest'
import { followupMailto, trialFollowups, type TrialWorkspaceRow } from '@/lib/admin/trial-followup'

const NOW = new Date('2026-12-06T12:00:00Z')
const inH = (h: number) => new Date(NOW.getTime() + h * 3_600_000).toISOString()
const row = (o: Partial<TrialWorkspaceRow>): TrialWorkspaceRow => ({
  workspace_id: 'w', workspace_name: 'Alan', owner_name: 'Ayşe Yılmaz', owner_email: 'a@example.com',
  plan: 'trial', status: 'active', trial_ends_at: inH(24), active_students: 0, homework_7d: 0, ...o,
})

describe('deneme takibi listesi (§6.5)', () => {
  it('48 saat içinde biten ve ödev döngüsüne girmemiş alanlar', () => {
    const list = trialFollowups([
      row({ workspace_id: 'a' }),
      row({ workspace_id: 'b', active_students: 3, homework_7d: 0, trial_ends_at: inH(5) }),
      row({ workspace_id: 'c', active_students: 3, homework_7d: 4 }),
      row({ workspace_id: 'd', trial_ends_at: inH(72) }),
      row({ workspace_id: 'e', trial_ends_at: inH(-1) }),
      row({ workspace_id: 'f', plan: 'licensed' }),
    ], NOW)
    expect(list.map(f => f.row.workspace_id)).toEqual(['b', 'a'])
    expect(list[0].reason).toMatch(/ödev vermemiş/)
    expect(list[1].reason).toMatch(/öğrenci eklememiş/)
  })

  it('e-posta taslağı yöneticinin kendi istemcisinde açılır; e-posta yoksa yok', () => {
    const [f] = trialFollowups([row({})], NOW)
    const url = followupMailto(f, 'İZ')!
    expect(url).toMatch(/^mailto:a@example\.com\?subject=/)
    expect(decodeURIComponent(url)).toContain('Merhaba Ayşe,')
    expect(followupMailto({ ...f, row: { ...f.row, owner_email: null } }, 'İZ')).toBeNull()
  })
})
