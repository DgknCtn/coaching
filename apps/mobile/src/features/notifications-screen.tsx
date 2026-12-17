import { useEffect, useState } from 'react'
import { AppState, Linking, StyleSheet, Switch, View } from 'react-native'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useAuth } from '@/auth/session'
import { PUSH_EVENTS, pushPermission, requestPushPermission, type PushPermission } from '@/lib/push'
import { supabase } from '@/lib/supabase'
import { radius, space, useTheme } from '@/theme/tokens'
import { BackLink } from '@/ui/back-link'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { toast } from '@/ui/toast'
import { InboxSection } from './inbox'
import { QuietHours } from './quiet-hours'
import { useTone } from '@/i18n/tone'

// BİLDİRİMLER — ön izin ekranı ve olay başına tercih (docs/mobile-plan.md
// §6.5). Sistem istemi yalnız "Bildirimleri aç" ile; reddedildiyse sistem
// ayarlarına yönlendirilir. Tercih satırı yoksa olay açık sayılır (169).

export function usePushPermission() {
  const [perm, setPerm] = useState<PushPermission | null>(null)
  useEffect(() => {
    const check = () => void pushPermission().then(setPerm)
    check()
    // Kullanıcı sistem ayarlarından dönünce durum tazelenir.
    const sub = AppState.addEventListener('change', s => s === 'active' && check())
    return () => sub.remove()
  }, [])
  return [perm, setPerm] as const
}

export function NotificationsScreen() {
  const { c } = useTheme()
  const { state } = useAuth()
  const qc = useQueryClient()
  const [perm, setPerm] = usePushPermission()
  const t = useTone()
  const profileId = state.status === 'signedIn' ? state.profile.id : null
  const area = state.status === 'signedIn' && state.access.kind === 'ok' ? state.access.area : null
  const events = PUSH_EVENTS.filter(e => e.role === area)

  const prefs = useQuery({
    queryKey: ['notification-prefs', profileId],
    enabled: !!profileId,
    queryFn: async () => {
      const { data, error } = await supabase.from('notification_preferences').select('event, enabled').eq('profile_id', profileId!)
      if (error) throw error
      return new Map((data ?? []).map(r => [r.event as string, r.enabled as boolean]))
    },
    meta: { persist: false },
  })
  const toggle = useMutation({
    mutationFn: async (v: { event: string; enabled: boolean }) => {
      const { error } = await supabase
        .from('notification_preferences')
        .upsert({ profile_id: profileId, event: v.event, enabled: v.enabled, updated_at: new Date().toISOString() })
      if (error) throw new Error(t('Tercih kaydedilemedi; tekrar deneyin.', 'Tercih kaydedilemedi; tekrar dene.'))
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['notification-prefs'] }),
    onError: (e: Error) => toast.error(e.message),
  })

  return (
    <Screen>
      <BackLink />
      <Text variant="heading" accessibilityRole="header">
        Bildirimler
      </Text>
      <InboxSection />
      <Text variant="title" accessibilityRole="header">
        Tercihler
      </Text>
      {events.length === 0 ? (
        <Text tone="muted">Bu hesap türü için henüz bildirim yok.</Text>
      ) : (
        <>
          <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
            <Text style={{ fontWeight: '600' }}>{t('Önemli anları kaçırmayın', 'Önemli anları kaçırma')}</Text>
            {events.map(e => (
              <Text key={e.event} variant="small">
                • {e.label}
              </Text>
            ))}
            <Text variant="caption" tone="muted">
              {t('Sessiz saatte bildirim gönderilmez (aşağıdan seçebilirsiniz). Kilit ekranında öğrencinin yalnız adı görünür.', 'Sessiz saatte bildirim gelmez (aşağıdan seçebilirsin). Kilit ekranında yalnız adın görünür.')}
            </Text>
            {perm === 'granted' ? (
              <Text variant="small" tone="success">
                Bildirimler bu cihazda açık.
              </Text>
            ) : perm === 'denied' ? (
              <Button label="Sistem ayarlarını aç" variant="secondary" onPress={() => void Linking.openSettings()} />
            ) : perm === 'undetermined' ? (
              <Button label="Bildirimleri aç" onPress={() => void requestPushPermission().then(setPerm)} />
            ) : null}
          </View>
          <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
            {events.map(e => (
              <View key={e.event} style={styles.row}>
                <Text style={styles.flex}>{e.label}</Text>
                <Switch
                  accessibilityLabel={e.label}
                  value={prefs.data?.get(e.event) ?? true}
                  disabled={!prefs.data || toggle.isPending}
                  onValueChange={v => toggle.mutate({ event: e.event, enabled: v })}
                  trackColor={{ true: c.primary }}
                />
              </View>
            ))}
          </View>
          <QuietHours />
        </>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  flex: { flex: 1 },
})
