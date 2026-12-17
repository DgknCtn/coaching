import { StyleSheet, View } from 'react-native'
import { useQuery } from '@tanstack/react-query'

import { authEventLabel } from '@iz/shared/auth-events'
import { eventTone, locationLabel, shortUserAgent } from '@iz/shared/auth-event-display'
import { formatRelativeTr } from '@iz/shared/format'
import { supabase } from '@/lib/supabase'
import { useTeacher } from '@/teacher/use-teacher'
import { radius, space, useTheme } from '@/theme/tokens'
import { BackLink } from '@/ui/back-link'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { queryFallback } from '@/ui/query-fallback'

// HESAP HAREKETLERİ — web /teacher/ayarlar/guvenlik ile aynı kaynak
// (teacher_auth_events: SECURITY DEFINER değil, çağıranın yetkisiyle okur).
// "Öğrencim giriyor mu, hesabıma başkası girdi mi" sorusu için son 30 olay.
type Row = { id: string; created_at: string; event_type: string; actor_name: string | null; ip: string | null; country: string | null; city: string | null; user_agent: string | null }

export default function Security() {
  const { c } = useTheme()
  const t = useTeacher()
  const q = useQuery({
    queryKey: ['teacher', 'auth-events', t?.workspaceId],
    enabled: !!t,
    meta: { persist: false },
    queryFn: async () => {
      const { data, error } = await supabase.rpc('teacher_auth_events', { p_workspace_id: t!.workspaceId, p_limit: 30, p_offset: 0 })
      if (error) throw error
      return (data ?? []) as Row[]
    },
  })

  return (
    <Screen>
      <BackLink label="Daha" />
      <Text variant="heading" accessibilityRole="header">
        Hesap hareketleri
      </Text>
      <Text variant="small" tone="muted">
        Çalışma alanınızdaki giriş, çıkış ve şifre olayları.
      </Text>
      {queryFallback(q, { what: 'Hesap hareketleri' })}
      {q.data?.length === 0 ? <Text tone="muted">Henüz kayıt yok.</Text> : null}
      {(q.data ?? []).map(r => {
        const tone = eventTone(r.event_type)
        return (
          <View key={r.id} style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
            <Text style={{ fontWeight: '600', color: tone === 'destructive' ? c.destructive : c.foreground }}>
              {authEventLabel(r.event_type)}
            </Text>
            <Text variant="small">{r.actor_name ?? '—'}</Text>
            <Text variant="caption" tone="muted">
              {formatRelativeTr(r.created_at)} · {shortUserAgent(r.user_agent)} · {locationLabel(r)}
            </Text>
          </View>
        )
      })}
    </Screen>
  )
}

const styles = StyleSheet.create({ card: { borderWidth: 1, borderRadius: radius.lg, padding: space[3], gap: 2 } })
