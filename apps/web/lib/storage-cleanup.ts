import type { SupabaseClient } from '@supabase/supabase-js'

// DEPO TEMİZLİK KUYRUĞU (166 · Denetim 2026-11 · O-06, KVKK).
//
// Öğrenci ya da hata kaydı silindiğinde tetikleyiciler silinecek dosyayı
// (path) ya da öğrencinin klasörünü (prefix) kuyruğa yazar. Dosyanın
// kendisi ancak Storage API ile silinebildiği için bu iş günlük
// zamanlanmış işten (/api/cron/hatirlatmalar) servis istemcisiyle çağrılır.
// Başarısız satır bir sonraki koşuda yeniden denenir; MAX_ATTEMPTS'ten
// sonra bırakılır ve last_error yönetim panelinde görünür kalır.

export const CLEANUP_BATCH = 200
export const MAX_ATTEMPTS = 5
const LIST_PAGE = 1000
const PROCESSED_RETENTION_DAYS = 30

type QueueRow = {
  id: number
  bucket: string
  path: string | null
  prefix: string | null
  attempts: number
}

export type CleanupSummary = { processed: number; failed: number; removedFiles: number }

/** Klasördeki dosya yolları. Yollar {alan}/{öğrenci}/{dosya}; alt klasör yok. */
async function listPrefix(supabase: SupabaseClient, bucket: string, prefix: string): Promise<string[]> {
  const folder = prefix.replace(/\/+$/, '')
  const out: string[] = []
  for (let offset = 0; ; offset += LIST_PAGE) {
    const { data, error } = await supabase.storage.from(bucket).list(folder, { limit: LIST_PAGE, offset })
    if (error) throw new Error(error.message)
    const files = (data ?? []).filter(f => f.id !== null)
    out.push(...files.map(f => `${folder}/${f.name}`))
    if ((data ?? []).length < LIST_PAGE) return out
  }
}

export async function processStorageCleanup(supabase: SupabaseClient, now = new Date()): Promise<CleanupSummary> {
  const summary: CleanupSummary = { processed: 0, failed: 0, removedFiles: 0 }

  const { data, error } = await supabase
    .from('storage_cleanup_queue')
    .select('id, bucket, path, prefix, attempts')
    .is('processed_at', null)
    .lt('attempts', MAX_ATTEMPTS)
    .order('created_at', { ascending: true })
    .limit(CLEANUP_BATCH)
  if (error) throw new Error(error.message)

  for (const row of (data ?? []) as QueueRow[]) {
    try {
      const paths = row.path ? [row.path] : await listPrefix(supabase, row.bucket, row.prefix!)
      if (paths.length) {
        const { error: removeError } = await supabase.storage.from(row.bucket).remove(paths)
        if (removeError) throw new Error(removeError.message)
      }
      summary.removedFiles += paths.length
      summary.processed++
      await supabase
        .from('storage_cleanup_queue')
        .update({ processed_at: now.toISOString(), attempts: row.attempts + 1, last_error: null })
        .eq('id', row.id)
    } catch (e) {
      summary.failed++
      await supabase
        .from('storage_cleanup_queue')
        .update({ attempts: row.attempts + 1, last_error: String((e as Error)?.message ?? e).slice(0, 500) })
        .eq('id', row.id)
    }
  }

  // İşlenmiş satırlar kanıt olarak 30 gün tutulur, sonra kuyruktan silinir.
  await supabase
    .from('storage_cleanup_queue')
    .delete()
    .not('processed_at', 'is', null)
    .lt('processed_at', new Date(now.getTime() - PROCESSED_RETENTION_DAYS * 86_400_000).toISOString())

  return summary
}
