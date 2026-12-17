import { useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'

import type { AdminTicketRow } from '@iz/shared/admin/types'
import { formatRelativeTr } from '@iz/shared/format'
import { useAdminTickets } from '@/admin/queries'
import { radius, space, useTheme } from '@/theme/tokens'
import { StatCard, StatRow } from '@/ui/stat-card'
import { Text } from '@/ui/text'
import { queryFallback } from '@/ui/query-fallback'

// TALEPLER (P8c) — web /admin/talepler: açıklar önce, "kaç gündür
// yanıtsız" görünür; son 90 günün özeti üstte.
const waitingDays = (iso: string, now: number) => Math.floor((now - new Date(iso).getTime()) / 86_400_000)
const replyTime = (h: number | null) =>
  h === null ? '—' : h < 1 ? `${Math.max(1, Math.round(h * 60))} dk` : h < 24 ? `${h.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} sa` : `${(h / 24).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} gün`

export default function AdminTickets() {
  const { c } = useTheme()
  const q = useAdminTickets()
  const fb = queryFallback(q, { what: 'Talepler' })
  const rows = q.data?.rows ?? []
  const open = rows.filter(r => r.status !== 'closed')
  const closed = rows.filter(r => r.status === 'closed').slice(0, 20)
  const m = q.data?.metrics
  const [now] = useState(() => Date.now())

  const item = (t: AdminTicketRow) => {
    const wait = t.status !== 'closed' ? waitingDays(t.last_message_at, now) : 0
    return (
      <Pressable
        key={t.ticket_id}
        accessibilityRole="link"
        onPress={() => router.push({ pathname: '/yonetim/talep', params: { id: t.ticket_id, subject: t.subject, closed: t.status === 'closed' ? '1' : '0' } })}
        style={({ pressed }) => [styles.card, { backgroundColor: c.card, borderColor: wait >= 2 ? c.destructive : c.border, opacity: pressed ? 0.85 : 1 }]}
      >
        <Text style={{ fontWeight: '600' }} numberOfLines={2}>
          {t.subject}
        </Text>
        <Text variant="small" tone="muted" numberOfLines={1}>
          {t.workspace_name}
          {t.opened_by ? ` · ${t.opened_by}` : ''} · {t.message_count} mesaj
        </Text>
        <Text variant="small" tone={wait >= 2 ? 'destructive' : 'muted'}>
          Son mesaj {formatRelativeTr(t.last_message_at)}
          {wait >= 2 ? ` · ${wait} gündür yanıtsız` : ''}
        </Text>
      </Pressable>
    )
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.background }]} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={q.isRefetching} tintColor={c.primary} onRefresh={() => void q.refetch()} />}
      >
        <Text variant="heading" accessibilityRole="header">
          Destek talepleri
        </Text>
        {fb ?? (
          <>
            {m ? (
              <StatRow>
                <StatCard label="Talep (90 gün)" value={String(m.tickets)} />
                <StatCard label="Yanıtlanan" value={String(m.answered)} />
                <StatCard label="İlk yanıt (medyan)" value={replyTime(m.median_first_reply_hours)} />
              </StatRow>
            ) : null}
            <Text style={styles.section}>Açık ({open.length})</Text>
            {open.length ? open.map(item) : <Text tone="muted">Açık talep yok.</Text>}
            {closed.length ? (
              <>
                <Text style={styles.section}>Kapananlar</Text>
                {closed.map(item)}
              </>
            ) : null}
          </>
        )}
        <View style={{ height: space[4] }} />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space[5], gap: space[3] },
  section: { fontWeight: '600', marginTop: space[2] },
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[1] },
})
