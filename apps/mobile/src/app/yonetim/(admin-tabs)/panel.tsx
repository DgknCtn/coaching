import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { router, type Href } from 'expo-router'

import { adminAttention } from '@iz/shared/admin/attention'
import { adminInbox, uncoveredAttention, urgentFirst, type InboxItem, type InboxTarget } from '@iz/shared/admin/inbox'
import { formatKurusShort } from '@iz/shared/format'
import { useAdminPanel } from '@/admin/queries'
import { openWebPanel } from '@/features/web-only'
import { space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { Arrow } from '@/ui/icon'
import { PullToRefresh } from '@/ui/pull-to-refresh'
import { ScreenRoot, ScreenScroll } from '@/ui/screen'
import { StatCard, StatRow } from '@/ui/stat-card'
import { Text } from '@/ui/text'
import { queryFallback } from '@/ui/query-fallback'

// PANEL — web /admin genel bakışın cep özeti: dikkat gerektirenler önce,
// sonra çalışma alanları, kullanıcılar ve sistem. Grafikler web'de.
const n = (v: number | null | undefined) => (v ?? 0).toLocaleString('tr-TR')
const SHOWN = 6
const IN_APP: Partial<Record<InboxTarget, Href>> = {
  musteriler: '/yonetim/musteriler',
  talepler: '/yonetim/talepler',
  gelir: '/yonetim/gelir',
  sistem: '/yonetim/sistem',
  // Silme kuyruğu Sistem ekranında (web'de ayrı Uyum sayfası).
  uyum: '/yonetim/sistem',
}

type Todo = Pick<InboxItem, 'id' | 'tone' | 'title' | 'detail' | 'target'> & { to?: Href }

function inboxHref(i: InboxItem): Href | undefined {
  if (i.ticketId) return { pathname: '/yonetim/talep', params: { id: i.ticketId, subject: i.title, closed: '0' } } as Href
  if (i.workspaceId) return { pathname: '/yonetim/calisma-alani', params: { id: i.workspaceId } } as Href
  return IN_APP[i.target]
}

export default function AdminPanel() {
  const { c } = useTheme()
  const q = useAdminPanel()
  const fb = queryFallback(q, { what: 'Panel' })
  const d = q.data
  const [now] = useState(() => Date.now())
  const [all, setAll] = useState(false)
  const todo: Todo[] = d
    ? urgentFirst<Todo>([
        ...adminInbox(d.inbox, now).map(i => ({ ...i, to: inboxHref(i) })),
        ...uncoveredAttention(adminAttention(d.overview, d.system), d.inbox).map(a => ({ ...a, id: a.text, title: a.text, detail: '', to: IN_APP[a.target] })),
      ])
    : []
  const partial = !!d && Object.values(d.inbox).some(v => v === null)
  const o = d?.overview
  const u = d?.counts
  const s = d?.system
  const trials = o?.trial_workspaces ?? 0
  const licensed = o?.licensed_workspaces ?? 0
  const conversion = trials + licensed > 0 ? `%${Math.round((licensed / (trials + licensed)) * 100)}` : '—'
  const failedCron = s?.cron.filter(j => j.ok === false).length ?? 0

  return (
    <ScreenRoot>
      <ScreenScroll
        contentContainerStyle={styles.content}
        refreshControl={<PullToRefresh onRefresh={() => q.refetch()} />}
      >
        <Text variant="heading" accessibilityRole="header">
          Yönetim
        </Text>
        {fb ?? (
          <>
            {partial ? (
              <Text variant="small" tone="muted" accessibilityRole="alert">
                Listenin bir bölümü alınamadı; eksik olabilir. Yenilemek için aşağı çekin.
              </Text>
            ) : null}
            {todo.length > 0 ? (
              <Card style={styles.card}>
                <Text style={{ fontWeight: '600' }} accessibilityRole="header">
                  Yapılacaklar ({todo.length})
                </Text>
                {(all ? todo : todo.slice(0, SHOWN)).map(a => (
                  <Pressable
                    key={a.id}
                    accessibilityRole="link"
                    accessibilityLabel={[a.tone === 'destructive' ? 'Acil' : null, a.title, a.detail].filter(Boolean).join(', ')}
                    accessibilityHint={a.to ? 'Uygulamada açar' : 'Web yönetim panelinde açar'}
                    onPress={() => {
                      if (a.to) router.push(a.to)
                      else void openWebPanel(`/admin/${a.target}`)
                    }}
                    style={styles.row}
                  >
                    <View style={[styles.dot, { backgroundColor: a.tone === 'destructive' ? c.destructive : c.warning }]} />
                    <View style={styles.flex}>
                      <Text variant="small" style={{ fontWeight: '600' }}>
                        {a.title}
                      </Text>
                      {a.detail ? (
                        <Text variant="small" tone="muted">
                          {a.detail}
                        </Text>
                      ) : null}
                    </View>
                    <Arrow to="right" />
                  </Pressable>
                ))}
                {!all && todo.length > SHOWN ? <Button label={`${todo.length - SHOWN} iş daha`} variant="ghost" onPress={() => setAll(true)} /> : null}
              </Card>
            ) : partial ? null : (
              <Text tone="muted">Bekleyen iş yok.</Text>
            )}

            <Text style={styles.section}>Çalışma alanları</Text>
            <StatRow>
              <StatCard label="Toplam" value={n(o?.total_workspaces)} />
              <StatCard label="Lisanslı" value={n(licensed)} hint={`deneme ${n(trials)}`} />
              <StatCard label="Dönüşüm" value={conversion} />
            </StatRow>
            <StatRow>
              <StatCard label="Gelir (toplam)" value={formatKurusShort(o?.revenue_kurus ?? 0)} />
              <StatCard label="Bekleyen" value={formatKurusShort(o?.pending_kurus ?? 0)} />
            </StatRow>

            <Text style={styles.section}>Kullanıcılar</Text>
            <StatRow>
              <StatCard label="Öğretmen" value={n(u?.teachers)} hint={`7 günde aktif ${n(u?.active_teachers_7d)}`} />
              <StatCard label="Öğrenci" value={n(u?.students)} hint={`7 günde aktif ${n(u?.active_students_7d)}`} />
              <StatCard label="Veli" value={n(u?.parents)} hint={`7 günde aktif ${n(u?.active_parents_7d)}`} />
            </StatRow>
            <StatRow>
              <StatCard label="Yeni alan (30 gün)" value={n(u?.new_workspaces_30d)} />
              <StatCard label="Açık talep" value={n(o?.open_tickets)} />
            </StatRow>

            <Text style={styles.section}>Sistem</Text>
            <StatRow>
              <StatCard label="Başarısız iş" value={n(failedCron)} tone={failedCron ? 'destructive' : undefined} hint="son çalıştırmalar" />
              <StatCard label="Silme" value={n(s?.deletion_pending)} hint={s?.deletion_due ? `${n(s.deletion_due)} süresi doldu` : undefined} tone={s?.deletion_due ? 'destructive' : undefined} />
              <StatCard label="PIN kilitli" value={n(s?.pin_locked)} />
            </StatRow>
          </>
        )}
      </ScreenScroll>
    </ScreenRoot>
  )
}

const styles = StyleSheet.create({
  content: { padding: space[5], gap: space[3] },
  card: { padding: space[4], gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 44 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  flex: { flex: 1 },
  section: { fontWeight: '600', marginTop: space[2] },
})
