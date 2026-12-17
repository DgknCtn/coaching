import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { readRepo } from './helpers/repo'
import { isPublicPath } from '@/lib/route-access'

vi.mock('server-only', () => ({}))
import { parentWeeklyPush,
  isWeeklyDay,
  parentWeeklyEnabled,
  summarizeWeek,
  unsubscribePath,
  verifyUnsubscribeToken,
  worthSending,
} from '@/lib/parent-weekly'
import { runParentWeekly } from '@/lib/parent-weekly-run'
import { parentWeeklyEmail } from '@/lib/email-templates'
import type { SendInput } from '@/lib/email'

// VELİ HAFTALIK ÖZETİ (§5.1-3, 182).

const SUNDAY = new Date('2026-12-06T06:00:00Z') // İstanbul Pazar 09:00
const MONDAY = new Date('2026-12-07T06:00:00Z')
const PARENT = '11111111-1111-4111-8111-111111111111'
const OFF = '22222222-2222-4222-8222-222222222222'
const STUDENT = '33333333-3333-4333-8333-333333333333'

afterEach(() => vi.unstubAllEnvs())

describe('kurallar', () => {
  it('yalnız İstanbul Pazarı', () => {
    expect(isWeeklyDay(SUNDAY)).toBe(true)
    expect(isWeeklyDay(MONDAY)).toBe(false)
    // UTC Cumartesi 22:30 = İstanbul Pazar 01:30
    expect(isWeeklyDay(new Date('2026-12-05T22:30:00Z'))).toBe(true)
  })

  it('anahtar kapalıyken gönderim yok', () => {
    vi.stubEnv('PARENT_WEEKLY_EMAIL', '')
    expect(parentWeeklyEnabled()).toBe(false)
    vi.stubEnv('PARENT_WEEKLY_EMAIL', '1')
    expect(parentWeeklyEnabled()).toBe(true)
  })

  it('haftalık sayım: bu hafta tarihli gruplar ve hafta sınırı olmadan gecikenler', () => {
    const s = summarizeWeek(
      [
        { due_date: '2026-12-03', homework_items: [{ status: 'approved', rejected_at: null }] },
        { due_date: '2026-12-05', homework_items: [{ status: 'pending_approval', rejected_at: null }] },
        { due_date: '2026-12-04', homework_items: [{ status: 'pending', rejected_at: null }] },
        { due_date: '2026-11-10', homework_items: [{ status: 'pending', rejected_at: null }] },
        { due_date: '2026-12-10', homework_items: [{ status: 'pending', rejected_at: null }] },
      ],
      SUNDAY
    )
    expect(s).toEqual({ dueThisWeek: 3, completed: 1, pendingApproval: 1, overdue: 2 })
  })

  it('boş hafta gönderilmez', () => {
    const empty = { dueThisWeek: 0, completed: 0, pendingApproval: 0, overdue: 0 }
    expect(worthSending(empty, null)).toBe(false)
    expect(worthSending(empty, '2026-12-08T15:00:00Z')).toBe(true)
  })

  it('abonelikten çıkma imzası profile bağlı; sır yoksa bağlantı üretilmez', () => {
    vi.stubEnv('PARENT_EMAIL_SECRET', 'test-sir')
    const path = unsubscribePath(PARENT)!
    const token = new URLSearchParams(path.split('?')[1]).get('t')!
    expect(verifyUnsubscribeToken(PARENT, token)).toBe(true)
    expect(verifyUnsubscribeToken(OFF, token)).toBe(false)
    expect(verifyUnsubscribeToken(PARENT, token.slice(1))).toBe(false)
    vi.stubEnv('PARENT_EMAIL_SECRET', '')
    vi.stubEnv('CRON_SECRET', '')
    expect(unsubscribePath(PARENT)).toBeNull()
  })

  it('sayfa oturumsuz açılır', () => {
    expect(isPublicPath('/bildirim-iptal')).toBe(true)
  })
})

describe('şablon', () => {
  it('ad kaçışlanır, kapatma bağlantısı ve veli ekranı bağlantısı var', () => {
    const c = parentWeeklyEmail({
      parentName: 'Ayşe <b>Yılmaz',
      studentName: 'Deniz Kaya',
      studentId: STUDENT,
      summary: { dueThisWeek: 3, completed: 1, pendingApproval: 1, overdue: 2 },
      nextSessionAt: '2026-12-08T15:00:00Z',
      unsubscribePath: '/bildirim-iptal?p=x&t=y',
    })
    expect(c.subject).toBe('Deniz · haftalık özet')
    expect(c.html).not.toContain('<b>')
    expect(c.text).toContain('3 ödev vardı')
    expect(c.text).toContain('Süresi geçmiş ve hâlâ açık 2 ödev')
    expect(c.text).toContain('Sıradaki ders')
    expect(c.text).toContain('/bildirim-iptal?p=x&t=y')
    expect(c.text).toContain(`/parent?student=${STUDENT}`)
  })
})

const upserts: { table: string; rows: unknown[]; opts: unknown }[] = []
function fakeDb(data: Record<string, unknown[]>) {
  const from = (table: string) => {
    const q: Record<string, unknown> = {}
    const self = () => q
    Object.assign(q, {
      select: self, eq: self, in: self, gte: self, lte: self, order: self, range: self,
      upsert: (rows: unknown[], opts: unknown) => (upserts.push({ table, rows, opts }), q),
      then: (resolve: (v: unknown) => void) => resolve({ data: data[table] ?? [], error: null }),
    })
    return q
  }
  return { from } as unknown as SupabaseClient
}

describe('push metni', () => {
  it('yalnız ilk ad; sayılar; boş haftada ders cümlesi', () => {
    expect(parentWeeklyPush('Deniz Kaya', { dueThisWeek: 3, completed: 1, pendingApproval: 1, overdue: 2 })).toEqual({
      title: 'Haftalık özet',
      body: 'Deniz: bu hafta 3 ödevden 1 tanesi tamamlandı, 1 tanesi onay bekliyor, 2 gecikmiş ödev var.',
    })
    expect(parentWeeklyPush('  Ali  ', { dueThisWeek: 0, completed: 0, pendingApproval: 0, overdue: 1 }).body).toBe('Ali: 1 gecikmiş ödev var.')
    expect(parentWeeklyPush('Ali Veli', { dueThisWeek: 0, completed: 0, pendingApproval: 0, overdue: 0 }).body).toBe(
      'Ali: bu hafta teslimi olan ödev yok; sıradaki ders yaklaşıyor.'
    )
  })
})

describe('gönderim adımı', () => {
  it('kapatmış veliye ve boş haftaya göndermez; e-posta bütçeye uyar, e-postasız veliye push gider', async () => {
    vi.stubEnv('PARENT_EMAIL_SECRET', 'test-sir')
    upserts.length = 0
    const db = fakeDb({
      parent_student_links: [
        { parent_profile_id: PARENT, student_id: STUDENT, workspace_id: 'w', students: { full_name: 'Deniz Kaya' }, profiles: { full_name: 'Ayşe', email: 'a@example.com' } },
        { parent_profile_id: OFF, student_id: STUDENT, workspace_id: 'w', students: { full_name: 'Deniz Kaya' }, profiles: { full_name: 'Can', email: 'c@example.com' } },
        { parent_profile_id: '44444444-4444-4444-8444-444444444444', student_id: STUDENT, workspace_id: 'w', students: { full_name: 'Deniz Kaya' }, profiles: { full_name: 'Ece', email: null } },
      ],
      notification_preferences: [{ profile_id: OFF }],
      homework_batches: [{ student_id: STUDENT, due_date: '2026-12-04', homework_items: [{ status: 'approved', rejected_at: null }] }],
      service_sessions: [],
    })
    const sent: SendInput[] = []
    const res = await runParentWeekly(db, SUNDAY, 10, async i => (sent.push(i), 'sent'))
    expect(sent.map(s => s.to)).toEqual(['a@example.com'])
    expect(sent[0].dedupeKey).toBe(`parent_weekly:${PARENT}:${STUDENT}:2026-12-06`)
    expect(res.counts.sent).toBe(1)
    // Yalnız kapatan veli atlanır; e-postası olmayan Ece push alır.
    expect(res.skipped).toBe(1)
    expect(res.pushQueued).toBe(2)
    const rows = upserts[0].rows as { recipient_profile_id: string; event: string; body: string; route: string; dedupe_key: string }[]
    expect(upserts[0]).toMatchObject({ table: 'notification_outbox', opts: { onConflict: 'dedupe_key', ignoreDuplicates: true } })
    expect(rows.map(r => r.recipient_profile_id)).toEqual([PARENT, '44444444-4444-4444-8444-444444444444'])
    expect(rows[0]).toMatchObject({ event: 'parent_weekly', route: '/ozet', dedupe_key: `parent_weekly:${PARENT}:${STUDENT}:2026-12-06:push` })
    // Kilit ekranında soyadı yok.
    expect(rows[0].body.startsWith('Deniz:')).toBe(true)
    expect(rows[0].body).not.toContain('Kaya')

    // E-posta bütçesi 0: e-posta yok ama push yine kuyruğa.
    upserts.length = 0
    const none: SendInput[] = []
    const r0 = await runParentWeekly(db, SUNDAY, 0, async i => (none.push(i), 'sent'))
    expect(none).toEqual([])
    expect(r0.pushQueued).toBe(2)
  })
})

describe('bağlantılar', () => {
  it('cron adımı anahtar ve Pazar koşuluna bağlı', () => {
    const route = readRepo('apps/web/app/api/cron/hatirlatmalar/route.ts')
    expect(route).toMatch(/parentWeeklyEnabled\(\) && isWeeklyDay\(now\)\)/)
    // E-posta kurulu değilse yalnız push: e-posta gönderimi atlanır.
    expect(route).toMatch(/emailOk \? sendEmail : async \(\) => 'skipped'/)
  })
  it('182 tercih olayını ekler ve servis rolüne yazdırır', () => {
    const sql = readRepo('supabase/migrations/182_parent_weekly_pref.sql')
    expect(sql).toMatch(/'parent_weekly'/)
    expect(sql).toMatch(/GRANT INSERT, UPDATE ON public\.notification_preferences TO service_role/)
  })
})
