import { Alert, RefreshControl, StyleSheet, View } from 'react-native'
import { FlashList } from '@shopify/flash-list'
import { router } from 'expo-router'
import { Image } from 'expo-image'
import { SafeAreaView } from 'react-native-safe-area-context'

import { formatIsoDayDate } from '@iz/shared/service-structure'
import { todayDateString } from '@iz/shared/homework-status'
import { REASON_LABEL } from '@iz/shared/mistakes/reasons'
import { todayStats } from '@iz/shared/mistakes/today'
import { useArchiveMistake, useDeleteMistake, useMistakes } from '@/student/mistake-queries'
import { radius, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { EmptyState } from '@/ui/empty-state'
import { Text } from '@/ui/text'
import { OutboxBanner } from '@/student/outbox-banner'
import { queryFallback } from '@/ui/query-fallback'

// HATA DEFTERİM — web /student/hata-defteri ile aynı veri
// (@iz/shared/mistakes/load) ve aynı tekrar takvimi (srs, 161).
export default function MistakeNotebook() {
  const { c } = useTheme()
  const q = useMistakes()
  const archive = useArchiveMistake()
  const remove = useDeleteMistake()
  const data = q.data
  const stats = data ? todayStats(data, todayDateString()) : null
  const visible = (data?.mistakes ?? []).filter(m => m.status !== 'archived')

  function confirmDelete(id: string) {
    // Silme geri alınamaz; fotoğraflar da silinir. Arşiv daha güvenli seçenek.
    Alert.alert('Kayıt silinsin mi?', 'Bu hata ve fotoğrafları kalıcı olarak silinir. Arşive taşımak geri alınabilir.', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Arşive taşı', onPress: () => archive.mutate(id) },
      { text: 'Sil', style: 'destructive', onPress: () => remove.mutate(id) },
    ])
  }

  // FlashList (P10b): fotoğraflı kartlar yüzlerce olabilir; yalnız görünenler
  // çizilir. Sorgu diske yazılmadığı için (imzalı fotoğraf adresleri)
  // çevrimdışında hep "bağlantı yok" durumu çıkar — artık takılmaz.
  const fb = queryFallback(q, { what: 'Hata Defterin', sen: true })
  const header = (
    <View style={styles.header}>
      <Text variant="heading" accessibilityRole="header">
        Hata Defterim
      </Text>
      <OutboxBanner />
      <Text tone="muted">Yanlış yaptığın soruları kaydet; unutmaman için doğru günlerde yeniden karşına çıkaralım.</Text>
      {data ? (
        <>
          <View style={styles.actions}>
            <View style={styles.flex}>
              <Button label={`Tekrara başla${stats?.due ? ` (${stats.due})` : ''}`} variant={stats?.due ? 'primary' : 'secondary'} onPress={() => router.push('/hata-tekrar')} />
            </View>
            <View style={styles.flex}>
              <Button label="Hata ekle" variant="secondary" onPress={() => router.push('/hata-yeni')} />
            </View>
          </View>
          <Button label="Çözdüğüm soruları gir" variant="ghost" onPress={() => router.push('/soru')} />
          {stats ? (
            <Text variant="small" tone="muted">
              Bugün {stats.reviewsToday} tekrar · {stats.inReview} tekrarda · {stats.learned} öğrenildi
            </Text>
          ) : null}
        </>
      ) : null}
    </View>
  )
  const empty = (
    <View>
      {fb ? (
        fb
      ) : !data ? (
        <EmptyState icon={{ ios: 'book.closed', android: 'menu_book' }} title="Hata Defteri şu an kullanılamıyor" description="Kısa süre sonra yeniden dene." />
      ) : (
        <EmptyState icon={{ ios: 'camera', android: 'photo_camera' }} title="Henüz kayıt yok" description="Yapamadığın bir sorunun fotoğrafını çekip deftere ekle." />
      )}
    </View>
  )

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.background }]} edges={['top', 'left', 'right']}>
      <FlashList
        data={data ? visible : []}
        keyExtractor={m => m.id}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ItemSeparatorComponent={Gap}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={q.isRefetching} tintColor={c.primary} onRefresh={() => void q.refetch()} />}
        renderItem={({ item: m }) => <MistakeCard m={m} onRemove={() => confirmDelete(m.id)} />}
      />
    </SafeAreaView>
  )
}

const Gap = () => <View style={{ height: space[3] }} />

type Mistake = NonNullable<ReturnType<typeof useMistakes>['data']>['mistakes'][number]

function MistakeCard({ m, onRemove }: { m: Mistake; onRemove: () => void }) {
  const { c } = useTheme()
  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      {m.questionPhotoUrl ? (
        <Image source={{ uri: m.questionPhotoUrl }} style={styles.photo} contentFit="cover" accessibilityLabel="Soru fotoğrafı" recyclingKey={m.id} />
      ) : null}
      <Text style={{ fontWeight: '600' }}>
        {m.subject}
        {m.topic ? ` · ${m.topic}` : ''}
      </Text>
      <Text variant="small" tone="muted">
        {[REASON_LABEL[m.reason], m.source, m.page_ref].filter(Boolean).join(' · ')}
      </Text>
      <Text variant="caption" tone={m.status === 'learned' ? 'success' : 'muted'}>
        {m.status === 'learned' ? 'Öğrenildi' : `Kutu ${m.box} · sonraki tekrar ${formatIsoDayDate(m.next_review_on)}`}
      </Text>
      {m.teacher_note ? (
        <View style={[styles.note, { backgroundColor: c.muted }]}>
          <Text variant="small">Öğretmenin notu: {m.teacher_note}</Text>
        </View>
      ) : null}
      <Button label="Kaldır" variant="ghost" onPress={onRemove} />
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space[5] },
  header: { gap: space[3], paddingBottom: space[4] },
  actions: { flexDirection: 'row', gap: space[3] },
  flex: { flex: 1 },
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[1] },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.lg, marginBottom: space[2] },
  note: { borderRadius: radius.md, padding: space[2], marginTop: space[1] },
})
