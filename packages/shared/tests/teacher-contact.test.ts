import { describe, expect, it } from 'vitest'
import { loadTeacherContact, saveOwnContact } from '../src/services/teacher-contact'

const fake = (tables: Record<string, { data?: unknown; error?: { message: string } }>, log: string[] = []) =>
  ({
    from: (t: string) => {
      const res = { data: null, error: null, ...tables[t] }
      const q: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => Promise.resolve(res).then(ok), maybeSingle: async () => res }
      for (const m of ['select', 'eq']) q[m] = () => q
      for (const m of ['upsert', 'delete']) q[m] = (v: unknown) => (log.push(`${m} ${JSON.stringify(v ?? null)}`), q)
      return q
    },
  }) as never
const ctx = { workspaceId: 'w', profileId: 'p' }

describe('öğretmenin veliye açtığı numara', () => {
  const rpc = (res: { data?: unknown; error?: unknown }) => ({ rpc: async () => ({ data: null, error: null, ...res }) }) as never
  it('ad ve paylaşılmışsa WhatsApp bağlantısı', async () => {
    expect(await loadTeacherContact(rpc({ data: { name: 'Deniz Aksoy', phone: '0532 111 22 33' } }), 's')).toEqual({ name: 'Deniz Aksoy', whatsapp: 'https://wa.me/905321112233' })
    expect(await loadTeacherContact(rpc({ data: { name: 'Deniz Aksoy', phone: null } }), 's')).toEqual({ name: 'Deniz Aksoy', whatsapp: null })
  })
  it('işlev yoksa ya da bağ yoksa null, hata yok', async () => {
    expect(await loadTeacherContact(rpc({ error: { message: 'function does not exist' } }), 's')).toBeNull()
    expect(await loadTeacherContact(rpc({ data: null }), 's')).toBeNull()
  })
  it('anlaşılmayan numara kaydedilmez', async () => {
    const log: string[] = []
    expect((await saveOwnContact(fake({}, log), ctx, '12345')).error).toMatch(/telefon/i)
    expect(log).toEqual([])
  })
  it('boş numara paylaşımı kapatır', async () => {
    const log: string[] = []
    expect(await saveOwnContact(fake({}, log), ctx, ' ')).toEqual({ success: true })
    expect(log).toEqual(['delete null'])
  })
})
