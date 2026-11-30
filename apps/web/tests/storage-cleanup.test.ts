import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { SupabaseClient } from '@supabase/supabase-js'
import { processStorageCleanup, MAX_ATTEMPTS } from '@/lib/storage-cleanup'
import { REPO_ROOT } from './helpers/repo'

// DENETİM 2026-11 · O-06 (KVKK): silinen öğrencinin fotoğrafları depoda
// kalmamalı. İki katman: (1) 166 her silme yolunu tetikleyiciyle yakalar,
// (2) günlük iş kuyruğu Storage API ile boşaltır.

const DIR = join(REPO_ROOT, 'supabase/migrations')
const sql166 = readFileSync(join(DIR, '166_storage_cleanup_queue.sql'), 'utf8')
  .split(/\r?\n/)
  .filter(l => !l.trimStart().startsWith('--'))
  .join('\n')

describe('166 · silme tetikleyicileri', () => {
  it('öğrenci ve hata kaydı silinince kuyruğa yazılıyor', () => {
    expect(sql166).toMatch(/CREATE TRIGGER students_queue_storage_cleanup\s+AFTER DELETE ON public\.students/)
    expect(sql166).toMatch(/CREATE TRIGGER mistakes_queue_photo_cleanup\s+AFTER DELETE ON public\.mistakes/)
    // Klasör yolu, depo politikasının beklediği {alan}/{öğrenci}/ biçiminde.
    expect(sql166).toMatch(/OLD\.workspace_id::TEXT \|\| '\/' \|\| OLD\.id::TEXT \|\| '\/'/)
    expect(sql166).toMatch(/OLD\.question_photo_path/)
    expect(sql166).toMatch(/OLD\.solution_photo_path/)
  })

  it('kuyruk istemci rollerine kapalı', () => {
    expect(sql166).toMatch(/ENABLE ROW LEVEL SECURITY/)
    expect(sql166).toMatch(/REVOKE ALL ON public\.storage_cleanup_queue FROM PUBLIC, anon, authenticated;/)
    expect(sql166).not.toMatch(/CREATE POLICY[^;]*storage_cleanup_queue/i)
    expect(sql166).not.toMatch(/GRANT[^;]*storage_cleanup_queue[^;]*TO[^;]*\b(anon|authenticated)\b/i)
  })

  it('bilinen her toplu silme yolu students satırını siliyor (tetikleyici yakalar)', () => {
    const all = readdirSync(DIR).filter(f => /^\d{3}_.*\.sql$/.test(f)).sort()
    const lastDef = (fn: string) => {
      let body = ''
      for (const f of all) {
        const s = readFileSync(join(DIR, f), 'utf8')
        const i = s.indexOf(`FUNCTION public.${fn}(`)
        if (i >= 0 && /CREATE OR REPLACE/.test(s.slice(Math.max(0, i - 30), i))) body = s.slice(i, s.indexOf('$fn$;', i))
      }
      return body
    }
    // Çalışma alanı silmesi students'ı zincirleme (ON DELETE CASCADE) siler;
    // AFTER DELETE satır tetikleyicisi zincirleme silmede de çalışır.
    expect(lastDef('admin_delete_workspace')).toMatch(/DELETE FROM public\.(workspaces|students)/)
    expect(lastDef('purge_archived_student')).toMatch(/DELETE FROM public\.students/)
    expect(lastDef('close_own_empty_workspace')).toMatch(/DELETE FROM public\.(workspaces|students)/)
  })

  it('günlük iş kuyruğu işliyor', () => {
    const cron = readFileSync(join(process.cwd(), 'app/api/cron/hatirlatmalar/route.ts'), 'utf8')
    expect(cron).toMatch(/await processStorageCleanup\(supabase\)/)
  })
})

/** Kuyruk ve depo için küçük bir sahte istemci. */
function fakeClient(rows: Array<Record<string, unknown>>, files: Record<string, string[]>, failRemove = false) {
  const removed: string[] = []
  const updates: Array<{ id: unknown; patch: Record<string, unknown> }> = []
  let deletedOld = false
  const query = () => {
    let patch: Record<string, unknown> | null = null
    let isDelete = false
    const q: Record<string, unknown> = {}
    const chain = () => q
    Object.assign(q, {
      select: chain, is: chain, lt: chain, order: chain, not: chain,
      limit: async () => ({ data: rows, error: null }),
      update: (p: Record<string, unknown>) => { patch = p; return q },
      delete: () => { isDelete = true; deletedOld = true; return q },
      eq: async (_c: string, id: unknown) => { if (patch) updates.push({ id, patch }); return { error: null } },
      then: (res: (v: unknown) => void) => { void isDelete; res({ error: null }) },
    })
    return q
  }
  const client = {
    from: () => query(),
    storage: {
      from: () => ({
        list: async (folder: string) => ({
          data: (files[folder] ?? []).map(name => ({ id: name, name })),
          error: null,
        }),
        remove: async (paths: string[]) => {
          if (failRemove) return { error: { message: 'depo hatası' } }
          removed.push(...paths)
          return { error: null }
        },
      }),
    },
  }
  return { client: client as unknown as SupabaseClient, removed, updates, deletedOld: () => deletedOld }
}

describe('processStorageCleanup', () => {
  it('tek dosyayı ve öğrencinin klasörünü siler, satırları işlenmiş yapar', async () => {
    const f = fakeClient(
      [
        { id: 1, bucket: 'mistake-photos', path: 'w/s1/a.webp', prefix: null, attempts: 0 },
        { id: 2, bucket: 'mistake-photos', path: null, prefix: 'w/s2/', attempts: 0 },
      ],
      { 'w/s2': ['x.webp', 'y.webp'] }
    )
    const r = await processStorageCleanup(f.client)
    expect(f.removed.sort()).toEqual(['w/s1/a.webp', 'w/s2/x.webp', 'w/s2/y.webp'])
    expect(r).toEqual({ processed: 2, failed: 0, removedFiles: 3 })
    expect(f.updates.every(u => typeof u.patch.processed_at === 'string')).toBe(true)
    expect(f.deletedOld()).toBe(true)
  })

  it('başarısız silmede satır işlenmiş sayılmaz, deneme artar ve hata yazılır', async () => {
    const f = fakeClient([{ id: 3, bucket: 'mistake-photos', path: 'w/s/a.webp', prefix: null, attempts: 1 }], {}, true)
    const r = await processStorageCleanup(f.client)
    expect(r.failed).toBe(1)
    expect(f.updates[0].patch).toMatchObject({ attempts: 2, last_error: 'depo hatası' })
    expect(f.updates[0].patch.processed_at).toBeUndefined()
    expect(MAX_ATTEMPTS).toBeGreaterThan(1)
  })
})
