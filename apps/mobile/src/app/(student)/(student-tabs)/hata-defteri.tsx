import { useState } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import { FlashList } from '@shopify/flash-list'
import { router } from 'expo-router'

import { formatIsoDayDate } from '@iz/shared/service-structure'
import { todayDateString } from '@iz/shared/homework-status'
import { formatNet } from '@iz/shared/mistakes/net'
import { nextReviewDay, subjectCounts } from '@iz/shared/mistakes/notebook'
import { todayStats } from '@iz/shared/mistakes/today'
import { useMistakes } from '@/student/mistake-queries'
import { MistakeSheet } from '@/student/mistake-sheet'
import { MistakeTile } from '@/student/mistake-tile'
import { OutboxBanner } from '@/student/outbox-banner'
import { space } from '@/theme/tokens'
import { useLargeText } from '@/ui/action-row'
import { EmptyState } from '@/ui/empty-state'
import { Fab, FAB_SPACE } from '@/ui/fab'
import { FilterRow } from '@/ui/filter-row'
import { FocusCard } from '@/ui/focus-card'
import { ListGroup } from '@/ui/list-group'
import { ListRow } from '@/ui/list-row'
import { PullToRefresh } from '@/ui/pull-to-refresh'
import { queryFallback } from '@/ui/query-fallback'
import { ScreenRoot } from '@/ui/screen'
import { Text } from '@/ui/text'

// HATA DEFTERİM (docs/mobil-ux-plan.md §6.2): fotoğraf ızgarası, ders
// süzgeci; ekranın tek ana işi günü gelen tekrar. Veri ve tekrar takvimi web
// ile aynı (@iz/shared/mistakes). Sorgu diske yazılmaz (imzalı adresler):
// çevrimdışında "bağlantı yok" çıkar.

const ALL = ''
/** Karenin en az eni: telefonda iki, tablette daha çok sütun. */
const TILE_MIN = 180
const addMistake = () => router.push('/hata-yeni')

export default function MistakeNotebook() {
  const q = useMistakes()
  const today = todayDateString()
  const columns = useColumns()
  const [picked, setPicked] = useState(ALL)
  const [openId, setOpenId] = useState<string | null>(null)
  const data = q.data
  const all = (data?.mistakes ?? []).filter(m => m.status !== 'archived')
  const subjects = subjectCounts(all)
  // Süzülen dersin son kaydı gidince liste boş kalmaz, hepsi görünür.
  const subject = subjects.some(s => s.subject === picked) ? picked : ALL
  const shown = subject === ALL ? all : all.filter(m => m.subject === subject)

  const fallback = queryFallback(q, { what: 'Hata Defterin', sen: true })
  const stats = data ? todayStats({ ...data, mistakes: all }, today) : null
  const header = (
    <View style={styles.header}>
      <View>
        <Text variant="heading" accessibilityRole="header">
          Hata Defterim
        </Text>
        {all.length > 0 ? (
          <Text variant="small" tone="muted">
            {all.length} kayıt{stats?.learned ? ` · ${stats.learned} öğrenildi` : ''}
          </Text>
        ) : null}
      </View>
      <OutboxBanner />
      {stats && all.length > 0 ? (
        stats.due > 0 ? (
          <FocusCard
            value={String(stats.due)}
            title="hatanın tekrar günü geldi"
            description="Bilemediğin yarın yeniden karşına çıkar."
            action={{ label: 'Tekrara başla', onPress: () => router.push('/hata-tekrar') }}
          />
        ) : (
          <Text tone="muted">{restLine(stats.reviewsToday > 0, nextReviewDay(all, today))}</Text>
        )
      ) : null}
      {stats ? (
        <ListGroup>
          <ListRow
            title="Soru Takibim"
            subtitle={stats.questionsToday > 0 ? `Bugün ${stats.questionsToday} soru · net ${formatNet(stats.netToday)}` : 'Bugün çözdüğün soruları gir'}
            onPress={() => router.push('/soru')}
          />
        </ListGroup>
      ) : null}
      {subjects.length > 1 ? (
        <FilterRow
          label="Ders"
          value={subject}
          onChange={setPicked}
          options={[
            { value: ALL, label: 'Tümü', count: all.length, spoken: `Tümü, ${all.length} kayıt` },
            ...subjects.map(s => ({ value: s.subject, label: s.subject, count: s.count, spoken: `${s.subject}, ${s.count} kayıt` })),
          ]}
        />
      ) : null}
    </View>
  )
  const empty = fallback ? (
    <>{fallback}</>
  ) : (
    <EmptyState
      icon={{ ios: 'camera', android: 'photo_camera' }}
      mascot="wave"
      title="Henüz kayıt yok"
      description="Yapamadığın sorunun fotoğrafını çek; unutmadan önce karşına yeniden çıkaralım."
      action={{ label: 'Hata ekle', onPress: addMistake }}
    />
  )

  return (
    <ScreenRoot>
      <FlashList
        key={columns}
        numColumns={columns}
        contentInsetAdjustmentBehavior="automatic"
        data={shown}
        keyExtractor={m => m.id}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        contentContainerStyle={styles.content}
        refreshControl={<PullToRefresh onRefresh={() => q.refetch()} />}
        renderItem={({ item }) => (
          <View style={styles.cell}>
            <MistakeTile mistake={item} today={today} onOpen={() => setOpenId(item.id)} />
          </View>
        )}
      />
      {all.length > 0 ? <Fab label="Hata ekle" icon={{ ios: 'camera.fill', android: 'photo_camera' }} onPress={addMistake} /> : null}
      <MistakeSheet mistake={all.find(m => m.id === openId) ?? null} today={today} onClose={() => setOpenId(null)} />
    </ScreenRoot>
  )
}

function useColumns() {
  const { width } = useWindowDimensions()
  return useLargeText() ? Math.max(1, Math.floor(width / (TILE_MIN * 2))) : Math.max(2, Math.floor(width / TILE_MIN))
}

function restLine(reviewed: boolean, next: { day: string; count: number } | null) {
  const now = reviewed ? 'Bugünün tekrarları bitti.' : 'Bugün tekrarın yok.'
  return next ? `${now} Sıradaki ${formatIsoDayDate(next.day)}, ${next.count} hata.` : now
}

const GAP = space[3]
const styles = StyleSheet.create({
  content: { paddingHorizontal: space[5] - GAP / 2, paddingTop: space[4], paddingBottom: FAB_SPACE },
  header: { gap: space[4], paddingHorizontal: GAP / 2, paddingBottom: space[3] },
  cell: { flex: 1, padding: GAP / 2 },
})
