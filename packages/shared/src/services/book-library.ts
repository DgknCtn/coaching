import type { SupabaseClient } from '@supabase/supabase-js'
import { dbErrorToTr } from '../errors'

// HAZIR KİTAP KÜTÜPHANESİ (069): sorumluların onayladığı ortak kitaplar.
// Kitap havuza KOPYALANIR; ödev hep kopyadan verilir.

export interface LibraryBook {
  id: string
  title: string
  subject: string
  publisher: string | null
  level_exam: string | null
}

const MAX = 6

/** Öğrencinin sınavına uyanlar önce; sıra korunur. */
export function suggestBooks<B extends { level_exam: string | null }>(books: readonly B[], exam: string | null): B[] {
  const levels = exam === 'YKS' ? ['TYT', 'AYT', 'YDT', 'YKS'] : [exam]
  const fits = (b: B) => levels.includes(b.level_exam)
  return [...books.filter(fits), ...books.filter(b => !fits(b))].slice(0, MAX)
}

/** Yayındaki kitaplar. Kütüphane alanı açılmamışsa boş liste. */
export async function listLibraryBooks(db: SupabaseClient): Promise<LibraryBook[]> {
  const ws = await db.rpc('library_workspace_id')
  if (ws.error) throw ws.error
  if (!ws.data) return []
  const { data, error } = await db
    .from('books')
    .select('id, title, subject, publisher, level_exam')
    .eq('workspace_id', ws.data as string)
    .eq('status', 'active')
    .eq('library_status', 'approved')
    .order('title')
    .limit(500)
  if (error) throw error
  return (data ?? []) as LibraryBook[]
}

/** Zaten havuzdaysa kopyalama atlanır; dönen kimlik havuzdaki kopyanındır. */
export async function copyLibraryBook(db: SupabaseClient, workspaceId: string, sourceId: string): Promise<{ bookId: string; error?: undefined } | { error: string }> {
  const copy = await db.rpc('copy_library_books', { p_workspace_id: workspaceId, p_book_ids: [sourceId] })
  if (copy.error) return { error: dbErrorToTr(copy.error.message) }
  const { data, error } = await db.from('books').select('id').eq('workspace_id', workspaceId).eq('library_source_book_id', sourceId).limit(1).maybeSingle()
  if (error || !data) return { error: 'Kitap havuzunuza eklendi ama açılamadı; tekrar deneyin.' }
  return { bookId: data.id as string }
}
