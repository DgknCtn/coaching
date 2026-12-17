import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router, type Href } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'

import { adminAttention, type AttentionTarget } from '@iz/shared/admin/attention'
import { formatKurusShort } from '@iz/shared/format'
import { useAdminPanel } from '@/admin/queries'
import { openWebPanel } from '@/features/web-only'
import { radius, space, useTheme } from '@/theme/tokens'
import { StatCard, StatRow } from '@/ui/stat-card'
import { Text } from '@/ui/text'
import { queryFallback } from '@/ui/query-fallback'

// PANEL — web /admin genel bakışın cep özeti: dikkat gerektirenler önce,
// sonra çalışma alanları, kullanıcılar ve sistem. Grafikler web'de.
const n = (v: number | null | undefined) => (v ?? 0).toLocaleString('tr-TR')
const IN_APP: Partial<Record<AttentionTarget, Href>> = {
  musteriler: '/yonetim/musteriler',
  talepler: '/yonetim/talepler',
  gelir: '/yonetim/gelir',
  sistem: '/yonetim/sistem',
  // Silme kuyruğu Sistem ekranında (web'de ayrı Uyum sayfası).
  uyum: '/yonetim/sistem',
}

export default function AdminPanel() {
  const { c } = useTheme()
  const q = useAdminPanel()
  const fb = queryFallback(q, { what: 'Panel' })
  const d = q.data
  const attention = d ? adminAttention(d.overview, d.system) : []
  const o = d?.overview
  const u = d?.counts
  const s = d?.system
  const trials = o?.trial_workspaces ?? 0
  const licensed = o?.licensed_workspaces ?? 0
  const conversion = trials + licensed > 0 ? `%${Math.round((licensed / (trials + licensed)) * 100)}` : '—'
  const failedCron = s?.cron.filter(j => j.ok === false).length ?? 0

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.background }]} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={q.isRefetching} tintColor={c.primary} onRefresh={() => void q.refetch()} />}
      >
        <Text variant="heading" accessibilityRole="header">
          Yönetim
        </Text>
        {fb ?? (
          <>
            {attention.length > 0 ? (
              <View style={[styles.card, { borderColor: c.border, backgroundColor: c.card }]}>
                <Text style={{ fontWeight: '600' }}>Dikkat gerektirenler</Text>
                {attention.map(a => (
                  <Pressable
                    key={a.text}
                    accessibilityRole="link"
                    accessibilityHint={IN_APP[a.target] ? 'Uygulamada açar' : 'Web yönetim panelinde açar'}
                    // Mobilde olan bölüm uygulamada, diğerleri web panelinde açılır.
                    onPress={() => {
                      const to = IN_APP[a.target]
                      if (to) router.push(to)
                      else void openWebPanel(`/admin/${a.target}`)
                    }}
                    style={styles.row}
                  >
                    <View style={[styles.dot, { backgroundColor: a.tone === 'destructive' ? c.destructive : c.warning }]} />
                    <Text variant="small" style={styles.flex}>
                      {a.text}
                    </Text>
                    <Text tone="muted">›</Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              <Text tone="muted">Dikkat gerektiren bir şey yok.</Text>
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
              <StatCard label="Silme bekleyen" value={n(s?.deletion_pending)} hint={s?.deletion_due ? `${n(s.deletion_due)} süresi doldu` : undefined} tone={s?.deletion_due ? 'destructive' : undefined} />
              <StatCard label="PIN kilitli" value={n(s?.pin_locked)} />
            </StatRow>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space[5], gap: space[3] },
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 44 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  flex: { flex: 1 },
  section: { fontWeight: '600', marginTop: space[2] },
})
