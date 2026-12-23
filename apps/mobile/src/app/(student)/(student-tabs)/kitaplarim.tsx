import { TERMS } from '@iz/shared/terms'
import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'

import { useBookProgress } from '@/student/books-queries'
import { MIN_TOUCH, space, useTheme } from '@/theme/tokens'
import { ActionItem, ActionRow } from '@/ui/action-row'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { EmptyState } from '@/ui/empty-state'
import { PullToRefresh } from '@/ui/pull-to-refresh'
import { ScreenRoot, ScreenScroll } from '@/ui/screen'
import { Text } from '@/ui/text'

// KİTAPLARIM — web /student "Kitap ilerlemem" bölümüyle aynı veri. Müfredat ve
// tekrar havuzu da buradan açılır (web'de ayrı menü öğeleri).
export default function MyBooks() {
  const { c } = useTheme()
  const q = useBookProgress()

  return (
    <ScreenRoot>
      <ScreenScroll
        contentContainerStyle={styles.content}
        refreshControl={<PullToRefresh onRefresh={() => q.refetch()} />}
      >
        <Text variant="heading" accessibilityRole="header">
          Kitaplar ve konular
        </Text>
        <ActionRow>
          <ActionItem>
            <Button label={TERMS.myTopicFlow} variant="secondary" onPress={() => router.push('/mufredat')} />
          </ActionItem>
          <ActionItem>
            <Button label={TERMS.forgotten} variant="secondary" onPress={() => router.push('/tekrar-havuzu')} />
          </ActionItem>
        </ActionRow>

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
              <Card
                key={p.book_id}
                accessibilityRole="link"
                accessibilityLabel={`${p.book_title}, yüzde ${pct} tamamlandı`}
                onPress={() => router.push({ pathname: '/kitap', params: { id: p.book_id } })}
                style={styles.card}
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
              </Card>
            )
          })
        )}
      </ScreenScroll>
    </ScreenRoot>
  )
}

const styles = StyleSheet.create({
  content: { padding: space[5], gap: space[4] },
  block: { gap: space[3] },
  row: { flexDirection: 'row', gap: space[3] },
  flex: { flex: 1 },
  card: { minHeight: MIN_TOUCH, padding: space[4], gap: space[3] },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  bar: { height: 8, borderRadius: 4 },
})
