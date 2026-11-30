import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'

import { useBookProgress } from '@/student/books-queries'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { EmptyState } from '@/ui/empty-state'
import { Text } from '@/ui/text'

// KİTAPLARIM — web /student "Kitap ilerlemem" bölümüyle aynı veri. Müfredat ve
// tekrar havuzu da buradan açılır (web'de ayrı menü öğeleri).
export default function MyBooks() {
  const { c } = useTheme()
  const q = useBookProgress()

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.background }]} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={q.isRefetching} tintColor={c.primary} onRefresh={() => void q.refetch()} />}
      >
        <Text variant="heading" accessibilityRole="header">
          Kitaplarım
        </Text>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button label="Müfredatım" variant="secondary" onPress={() => router.push('/mufredat')} />
          </View>
          <View style={styles.flex}>
            <Button label="Tekrar havuzu" variant="secondary" onPress={() => router.push('/tekrar-havuzu')} />
          </View>
        </View>

        {q.isError ? (
          <View style={styles.block}>
            <EmptyState icon={{ ios: 'wifi.exclamationmark', android: 'wifi_off' }} title="Kitapların yüklenemedi" description="İnternet bağlantını kontrol edip tekrar dene." />
            <Button label="Tekrar dene" onPress={() => void q.refetch()} />
          </View>
        ) : q.isPending ? (
          <Text tone="muted">Kitapların yükleniyor…</Text>
        ) : (q.data ?? []).length === 0 ? (
          <EmptyState
            icon={{ ios: 'books.vertical', android: 'menu_book' }}
            title="Henüz kitabın yok"
            description="Öğretmenin sana bir kitap atadığında ilerlemen burada görünecek."
          />
        ) : (
          q.data!.map(p => {
            const pct = Number(p.completion_percentage ?? 0)
            return (
              <Pressable
                key={p.book_id}
                accessibilityRole="link"
                accessibilityLabel={`${p.book_title}, yüzde ${pct} tamamlandı`}
                onPress={() => router.push({ pathname: '/kitap', params: { id: p.book_id } })}
                style={({ pressed }) => [styles.card, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.85 : 1 }]}
              >
                <View style={styles.cardHead}>
                  <View style={styles.flex}>
                    <Text style={{ fontWeight: '600' }}>{p.book_title}</Text>
                    {p.subject ? <Text variant="small" tone="muted">{p.subject}</Text> : null}
                  </View>
                  <Text style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>%{pct}</Text>
                </View>
                <View style={[styles.track, { backgroundColor: c.muted }]}>
                  <View style={[styles.bar, { width: `${Math.min(100, Math.max(0, pct))}%`, backgroundColor: c.primary }]} />
                </View>
              </Pressable>
            )
          })
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space[5], gap: space[4], flexGrow: 1 },
  block: { gap: space[3] },
  row: { flexDirection: 'row', gap: space[3] },
  flex: { flex: 1 },
  card: { minHeight: MIN_TOUCH, borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[3] },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  bar: { height: 8, borderRadius: 4 },
})
