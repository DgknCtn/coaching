import { randomUUID } from 'node:crypto'
import { createClient } from '@/lib/supabase/server'
import { uuidSchema } from '@/lib/validation'

/**
 * SON İŞLEMİ GERİ AL (Revize 4.1 D2, migration 206).
 *
 * Bu istemciyle yapılan her çağrı `x-undo-id` başlığını taşır; veritabanı o
 * çağrılarda değişen satırların eski halini saklar. `ready()` geri alınacak bir
 * kayıt varsa kimliği döner; 206 uygulanmamışsa ya da hiçbir satır
 * değişmediyse boş döner ve ekran "Geri al" göstermez.
 *
 * Birden çok çağrı tek işlemse (önce geri gönder, sonra devret) ekran aynı
 * kimliği ikisine de verir.
 */
export async function undoableClient(id?: string) {
  const undoId = id && uuidSchema.safeParse(id).success ? id.toLowerCase() : randomUUID()
  const supabase = await createClient({ 'x-undo-id': undoId })
  return {
    supabase,
    async ready(): Promise<string | undefined> {
      const { data, error } = await supabase.rpc('undo_ready', { p_undo_id: undoId })
      return !error && data === true ? undoId : undefined
    },
  }
}
