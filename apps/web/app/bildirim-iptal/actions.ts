'use server'

import { redirect } from 'next/navigation'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { PARENT_WEEKLY_EVENT, verifyUnsubscribeToken } from '@/lib/parent-weekly'
import { uuidSchema } from '@/lib/validation'

// Veli haftalık özetini kapatır (182). Oturum yok; yetki imzalı bağlantı.
// Tercih servis rolüyle yazılır: tablo RLS'i yalnız kendi oturumuna açık.
export async function unsubscribeParentWeeklyAction(formData: FormData) {
  const profileId = String(formData.get('p') ?? '')
  const token = String(formData.get('t') ?? '')
  if (!uuidSchema.safeParse(profileId).success || !verifyUnsubscribeToken(profileId, token)) {
    redirect('/bildirim-iptal?durum=gecersiz')
  }
  const db = createServiceClient() as unknown as SupabaseClient
  const { error } = await db
    .from('notification_preferences')
    .upsert(
      { profile_id: profileId, event: PARENT_WEEKLY_EVENT, enabled: false, updated_at: new Date().toISOString() },
      { onConflict: 'profile_id,event' }
    )
  if (error) {
    console.error('[bildirim-iptal] tercih yazılamadı:', error.code)
    redirect('/bildirim-iptal?durum=hata')
  }
  redirect('/bildirim-iptal?durum=tamam')
}
