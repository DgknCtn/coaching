import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'

import { STATUS_LABEL } from '@iz/shared/student-status'
import { formatDateTr } from '@iz/shared/format'
import { useAuth } from '@/auth/session'
import { useMarkNoteSeen, useTeacherToday } from '@/teacher/today-queries'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { EmptyState } from '@/ui/empty-state'
import { Text } from '@/ui/text'
import { NotificationPrompt } from '@/features/notification-prompt'
import { SetupChecklist, WelcomeCard } from '@/features/first-run'

// BUGÜN — web /teacher ile aynı kaynaklar (@iz/shared/loaders/teacher-today):
// bugünün görüşmeleri, onay bekleyenler, dikkat isteyen öğrenciler ve
// öğrencilerin gün notları. "Gördüm" bir görev değil, liste temizlemedir.
const time = (iso: string) => new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

export default function Today() {
  const { c } = useTheme()
  const { state } = useAuth()
  const q = useTeacherToday()
  const seen = useMarkNoteSeen()
  const d = q.data
  const first = state.status === 'signedIn' ? state.profile.fullName?.split(' ')[0] : null
  const dateLabel = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())

  const card = (children: React.ReactNode, title: string) => (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={{ fontWeight: '600' }} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  )

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.background }]} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={q.isRefetching} tintColor={c.primary} onRefresh={() => void q.refetch()} />}
      >
        <Text variant="heading" accessibilityRole="header">
          {first ? `Merhaba ${first}` : 'Bugün'}
        </Text>
        <Text tone="muted">{dateLabel}</Text>
        <WelcomeCard name={first ?? null} body="Öğrencilerinizin bugünkü durumu, onay bekleyen ödevler ve görüşmeleriniz burada. Aşağıdaki adımlarla kurulumu tamamlayın." />
        <SetupChecklist />
        <NotificationPrompt />

        {q.isError ? (
          <View style={styles.block}>
            <EmptyState icon={{ ios: 'wifi.exclamationmark', android: 'wifi_off' }} title="Bugün yüklenemedi" description="İnternet bağlantınızı kontrol edip tekrar deneyin." />
            <Button label="Tekrar dene" onPress={() => void q.refetch()} />
          </View>
        ) : !d ? (
          <Text tone="muted">Yükleniyor…</Text>
        ) : d.studentCount === 0 ? (
          <View style={styles.block}>
            <EmptyState icon={{ ios: 'person.badge.plus', android: 'person_add' }} title="Henüz öğrenciniz yok" description="İlk öğrencinizi ekleyin; ödevleri buradan verip onaylayabilirsiniz." />
            <Button label="Öğrenci ekle" onPress={() => router.push('/ogrenci-duzenle')} />
          </View>
        ) : (
          <View style={styles.block}>
            {/* Hızlı eylemler (§5.1): Ödev ver = 3 dokunuş (bu düğme → öğrenci → form). */}
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button label="Ödev ver" onPress={() => router.push('/ogrenciler?hedef=odev')} />
              </View>
              <View style={styles.flex}>
                <Button label="Öğrenci ekle" variant="secondary" onPress={() => router.push('/ogrenci-duzenle')} />
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/onaylar')}
              style={[styles.card, styles.row, { backgroundColor: d.approvalCount ? c.muted : c.card, borderColor: d.approvalCount ? c.primary : c.border }]}
            >
              <View style={styles.flex}>
                <Text style={{ fontWeight: '600' }}>Onay bekleyen</Text>
                <Text variant="small" tone="muted">
                  {d.approvalCount ? `${d.approvalStudents} öğrenciden ${d.approvalCount} çalışma` : 'Bekleyen teslim yok'}
                </Text>
              </View>
              <Text variant="title" tone={d.approvalCount ? 'primary' : 'muted'}>
                {d.approvalCount}
              </Text>
            </Pressable>

            {card(
              d.sessions === null ? (
                <Text variant="small" tone="muted">Görüşmeler şu an alınamadı.</Text>
              ) : d.sessions.length === 0 ? (
                <Text variant="small" tone="muted">Bugün planlı görüşme yok.</Text>
              ) : (
                d.sessions.map(s => (
                  <View key={s.id} style={styles.row}>
                    <Text style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>{time(s.at)}</Text>
                    <Text style={styles.flex}>{s.studentName}</Text>
                    <Text variant="caption" tone="muted">
                      {s.kind === 'ders' ? 'Ders' : 'Koçluk'}
                    </Text>
                  </View>
                ))
              ),
              'Bugünün görüşmeleri'
            )}

            {d.attention.length
              ? card(
                  d.attention.slice(0, 8).map(a => (
                    <Pressable
                      key={a.studentId}
                      accessibilityRole="link"
                      onPress={() => router.push({ pathname: '/ogrenci', params: { id: a.studentId } })}
                      style={[styles.row, { minHeight: MIN_TOUCH }]}
                    >
                      <Text style={styles.flex}>{a.name}</Text>
                      <Text variant="caption" style={{ color: a.status === 'mudahale' ? c.destructive : c.warning, fontWeight: '600' }}>
                        {STATUS_LABEL[a.status]}
                      </Text>
                    </Pressable>
                  )),
                  'Dikkat isteyenler'
                )
              : null}

            {d.notes.filter(n => !n.seen).length
              ? card(
                  d.notes
                    .filter(n => !n.seen)
                    .map(n => (
                      <View key={n.id} style={[styles.note, { borderColor: c.border }]}>
                        <Text variant="small" style={{ fontWeight: '600' }}>
                          {n.studentName} · {formatDateTr(n.date)}
                        </Text>
                        <Text variant="small">{n.text}</Text>
                        <Button label="Gördüm" variant="ghost" onPress={() => seen.mutate(n.id)} />
                      </View>
                    )),
                  'Öğrencilerin gün notları'
                )
              : null}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space[5], gap: space[3], flexGrow: 1 },
  block: { gap: space[3] },
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  flex: { flex: 1 },
  note: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space[2], gap: 2 },
})
