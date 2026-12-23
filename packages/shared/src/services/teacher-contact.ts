import type { SupabaseClient } from '@supabase/supabase-js'
import { dbErrorToTr } from '../errors'
import { waLink } from '../wa-link'
import type { Err, Ok } from './teacher-settings'

// VELİYE AÇILAN NUMARA (201): öğretmen ayarlardan yazarsa bağlı veliler
// "WhatsApp'tan yaz" düğmesini görür; yazmazsa ya da silerse görmez.
// Migration uygulanmamış veritabanında tablo yoktur: veli düğmeyi, öğretmen
// ayarı görmez; başka hiçbir şey bozulmaz.

const TABLE = 'teacher_parent_contacts'

/** Veli için: öğretmenin adı ve açtıysa WhatsApp bağlantısı. Alınamazsa null; ekranın geri kalanı bozulmaz. */
export async function loadTeacherContact(db: SupabaseClient, studentId: string): Promise<{ name: string; whatsapp: string | null } | null> {
  const { data, error } = await db.rpc('parent_teacher_contact', { p_student_id: studentId })
  const row = data as { name: string | null; phone: string | null } | null
  return error || !row?.name ? null : { name: row.name, whatsapp: waLink(row.phone) }
}

/** Öğretmenin kendi ayarı. `null`: bu veritabanında özellik yok, ayar çizilmez. */
export async function loadOwnContact(db: SupabaseClient, ctx: { workspaceId: string; profileId: string }): Promise<{ phone: string } | null> {
  const { data, error } = await db.from(TABLE).select('phone').eq('workspace_id', ctx.workspaceId).eq('profile_id', ctx.profileId).maybeSingle()
  return error ? null : { phone: (data?.phone as string | undefined) ?? '' }
}

/** Boş numara paylaşımı kapatır. */
export async function saveOwnContact(db: SupabaseClient, ctx: { workspaceId: string; profileId: string }, input: string): Promise<Ok | Err> {
  const phone = input.trim()
  if (phone && !waLink(phone)) return { error: 'Telefon numarası anlaşılamadı. Örnek: 05xx xxx xx xx' }
  const { error } = phone
    ? await db.from(TABLE).upsert({ workspace_id: ctx.workspaceId, profile_id: ctx.profileId, phone }, { onConflict: 'workspace_id,profile_id' })
    : await db.from(TABLE).delete().eq('workspace_id', ctx.workspaceId).eq('profile_id', ctx.profileId)
  return error ? { error: dbErrorToTr(error.message) } : { success: true }
}
