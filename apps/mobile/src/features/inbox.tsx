import { useEffect } from 'react'
import { AppState, Pressable, StyleSheet, View } from 'react-native'
import * as Notifications from 'expo-notifications'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { formatDateTimeTr } from '@iz/shared/format'
import { useAuth } from '@/auth/session'
import { openRoute } from '@/lib/open-route'
import { routeFromNotification } from '@/lib/push'
import { supabase } from '@/lib/supabase'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Text } from '@/ui/text'
import { toast } from '@/ui/toast'
import { useTone } from '@/i18n/tone'

// UYGULAMA İÇİ BİLDİRİM MERKEZİ (mobile-app-plan §10, migration 194).
// Giden kutusundaki KENDİ satırları (RLS + sütun yetkisi); push kapalı
// olsa da çalışır. Rozet (iOS badge) sunucudaki okunmamış sayıdan.

export type InboxItem = { id: number; event: string; title: string; body: string; route: string | null; created_at: string; read_at: string | null }

const KEY = ['inbox'] as const

function useProfileId() {
  const { state } = useAuth()
  return state.status === 'signedIn' ? state.profile.id : null
}

export function useInbox() {
  const profileId = useProfileId()
  return useQuery({
    queryKey: [...KEY, profileId],
    enabled: !!profileId,
    // Bildirim metni kişisel: diske yazılmaz.
    meta: { persist: false },
    queryFn: async (): Promise<InboxItem[]> => {
      const { data, error } = await supabase
        .from('notification_outbox')
        .select('id, event, title, body, route, created_at, read_at')
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) throw error
      return (data ?? []) as InboxItem[]
    },
  })
}

export const unreadCount = (items: InboxItem[] | undefined) => (items ?? []).filter(i => !i.read_at).length

/** `ids` yoksa hepsi okundu. */
export function useMarkRead() {
  const qc = useQueryClient()
  const t = useTone()
  return useMutation({
    mutationFn: async (ids?: number[]) => {
      let q = supabase.from('notification_outbox').update({ read_at: new Date().toISOString() }).is('read_at', null)
      if (ids) q = q.in('id', ids)
      const { error } = await q
      if (error) throw new Error(t('Bildirimler işaretlenemedi; tekrar deneyin.', 'Bildirimler işaretlenemedi; tekrar dene.'))
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: KEY }),
    onError: (e: Error) => toast.error(e.message),
  })
}

/** Uygulama simgesindeki sayı okunmamış bildirimle eşit (öne gelince tazelenir). */
export function useBadgeSync() {
  const q = useInbox()
  const n = unreadCount(q.data)
  useEffect(() => {
    if (q.data) void Notifications.setBadgeCountAsync(n).catch(() => {})
  }, [n, q.data])
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => s === 'active' && void q.refetch())
    return () => sub.remove()
  }, [q])
}

export function InboxSection() {
  const { c } = useTheme()
  const q = useInbox()
  const mark = useMarkRead()
  const t = useTone()
  const { state } = useAuth()
  const area = state.status === 'signedIn' && state.access.kind === 'ok' ? state.access.area : null
  const items = q.data ?? []
  const unread = unreadCount(items)

  const open = (i: InboxItem) => {
    if (!i.read_at) mark.mutate([i.id])
    const route = routeFromNotification({ route: i.route })
    if (route && area) openRoute(route, area)
  }

  return (
    <View style={styles.block}>
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header" style={styles.flex}>
          Gelen bildirimler{unread ? ` (${unread})` : ''}
        </Text>
        {unread ? <Button label="Tümünü okundu yap" variant="ghost" loading={mark.isPending} onPress={() => mark.mutate(undefined)} /> : null}
      </View>
      {q.isPending ? (
        <Text tone="muted">Yükleniyor…</Text>
      ) : q.isError ? (
        <Text tone="muted">{t('Bildirimler yüklenemedi; bağlantınızı kontrol edin.', 'Bildirimler yüklenemedi; bağlantını kontrol et.')}</Text>
      ) : items.length === 0 ? (
        <Text tone="muted">Henüz bildirim yok. Son 30 günün bildirimleri burada görünür.</Text>
      ) : (
        items.map(i => (
          <Pressable
            key={i.id}
            accessibilityRole="button"
            accessibilityLabel={`${i.read_at ? '' : 'Okunmadı. '}${i.title}. ${i.body}`}
            onPress={() => open(i)}
            style={[styles.item, { borderColor: i.read_at ? c.border : c.primary, backgroundColor: i.read_at ? c.card : c.muted }]}
          >
            <View style={styles.flex}>
              <Text style={{ fontWeight: i.read_at ? '400' : '700' }}>{i.title}</Text>
              <Text variant="small" tone="muted">
                {i.body}
              </Text>
              <Text variant="caption" tone="muted">
                {formatDateTimeTr(i.created_at)}
              </Text>
            </View>
            {!i.read_at ? <View accessibilityElementsHidden style={[styles.dot, { backgroundColor: c.primary }]} /> : null}
          </Pressable>
        ))
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  block: { gap: space[2] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  flex: { flex: 1 },
  item: { minHeight: MIN_TOUCH, borderWidth: 1, borderRadius: radius.lg, padding: space[3], flexDirection: 'row', alignItems: 'center', gap: space[2] },
  dot: { width: 10, height: 10, borderRadius: 5 },
})
