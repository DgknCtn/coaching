import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'

import { ticketWait } from '@iz/shared/admin/inbox'
import type { AdminTicketRow } from '@iz/shared/admin/types'
import { formatRelativeTr } from '@iz/shared/format'
import { useAdminTickets } from '@/admin/queries'
import { space } from '@/theme/tokens'
import { Card } from '@/ui/card'
import { PullToRefresh } from '@/ui/pull-to-refresh'
import { ScreenRoot, ScreenScroll } from '@/ui/screen'
import { StatCard, StatRow } from '@/ui/stat-card'
import { Text } from '@/ui/text'
import { queryFallback } from '@/ui/query-fallback'

// TALEPLER (P8c) — web /admin/talepler: açıklar önce, "kaç gündür
// yanıtsız" görünür; son 90 günün özeti üstte.
const replyTime = (h: number | null) =>
  h === null ? '—' : h < 1 ? `${Math.max(1, Math.round(h * 60))} dk` : h < 24 ? `${h.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} sa` : `${(h / 24).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} gün`

export default function AdminTickets() {
  const q = useAdminTickets()
  const fb = queryFallback(q, { what: 'Talepler' })
  const rows = q.data?.rows ?? []
  // Sıra bizde: en uzun bekleyen üstte. Yanıtlananda sıra müşteridedir.
  const ours = rows.filter(r => r.status === 'open').sort((a, b) => Date.parse(a.last_message_at) - Date.parse(b.last_message_at))
  const theirs = rows.filter(r => r.status !== 'open' && r.status !== 'closed')
  const closed = rows.filter(r => r.status === 'closed').slice(0, 20)
  const m = q.data?.metrics
  const [now] = useState(() => Date.now())

  const item = (t: AdminTicketRow) => {
    const { ours: waiting, days } = ticketWait(t, now)
    const wait = waiting ? days : 0
    return (
      <Card
        key={t.ticket_id}
        accessibilityRole="link"
        onPress={() => router.push({ pathname: '/yonetim/talep', params: { id: t.ticket_id, subject: t.subject, closed: t.status === 'closed' ? '1' : '0' } })}
        outline={wait >= 2 ? 'destructive' : undefined}
        style={styles.card}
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
      </Card>
    )
  }

  return (
    <ScreenRoot>
      <ScreenScroll
        contentContainerStyle={styles.content}
        refreshControl={<PullToRefresh onRefresh={() => q.refetch()} />}
      >
        <Text variant="heading" accessibilityRole="header">
          Destek talepleri
        </Text>
        {fb ?? (
          <>
            {m ? (
              <StatRow>
                <StatCard label="Talep" value={String(m.tickets)} hint="90 günde" />
                <StatCard label="Yanıtlanan" value={String(m.answered)} />
                <StatCard label="İlk yanıt" value={replyTime(m.median_first_reply_hours)} hint="ortanca" />
              </StatRow>
            ) : null}
            <Text style={styles.section}>Yanıt bekleyen ({ours.length})</Text>
            {ours.length ? ours.map(item) : <Text tone="muted">Yanıt bekleyen talep yok.</Text>}
            {theirs.length ? (
              <>
                <Text style={styles.section}>Yanıtlanan ({theirs.length})</Text>
                {theirs.map(item)}
              </>
            ) : null}
            {closed.length ? (
              <>
                <Text style={styles.section}>Kapananlar</Text>
                {closed.map(item)}
              </>
            ) : null}
          </>
        )}
        <View style={{ height: space[4] }} />
      </ScreenScroll>
    </ScreenRoot>
  )
}

const styles = StyleSheet.create({
  content: { padding: space[5], gap: space[3] },
  section: { fontWeight: '600', marginTop: space[2] },
  card: { padding: space[4], gap: space[1] },
})
