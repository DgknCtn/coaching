import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'

import { buildProtectionPool, contactAmountLabel, summarizePool, type PoolPriority } from '@iz/shared/protection-pool'
import { todayDateString } from '@iz/shared/homework-status'
import { useProtectionPool } from '@/student/plan-queries'
import { radius, space, useTheme, type Palette } from '@/theme/tokens'
import { Chips } from '@/ui/chips'
import { EmptyState } from '@/ui/empty-state'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { queryFallback } from '@/ui/query-fallback'

// TEKRAR — web /student/review ile aynı hesap (@iz/shared/protection-pool).
// Zorunlu bir program değil; unutmamak için hatırlatıcı.
const PRIORITY_LABEL: Record<PoolPriority, string> = {
  priority: 'Uzun süredir dokunmadın',
  watch: 'Yaklaşıyor',
  normal: 'Yeni çalıştın',
}
const PRIORITY_TONE: Record<PoolPriority, keyof Palette> = { priority: 'destructive', watch: 'warning', normal: 'mutedForeground' }

export default function ReviewPool() {
  const { c } = useTheme()
  const [scope, setScope] = useState<string | null>(null)
  const q = useProtectionPool(scope)
  const fb = queryFallback(q, { what: 'Tekrar havuzu', sen: true })
  const d = q.data
  const pool = d ? buildProtectionPool(d.rows, todayDateString()) : []
  const summary = d ? summarizePool(d.rows, pool) : null

  return (
    <Screen>
      <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12}>
        <Text tone="primary">‹ Kitaplarım</Text>
      </Pressable>
      <Text variant="heading" accessibilityRole="header">
        Tekrar
      </Text>
      <Text tone="muted">Daha önce çalıştığın ama bir süredir dönmediğin konular. Unutmamak için.</Text>
      {fb ? (
        fb
      ) : !d || d.scopes.length === 0 ? (
        <EmptyState icon={{ ios: 'checkmark.shield', android: 'verified_user' }} title="Henüz izlenen ders yok" description="Öğretmenin senin için bir konu planı kurduğunda bu liste çalışmaya başlar." />
      ) : (
        <View style={styles.block}>
          {d.scopes.length > 1 ? (
            <Chips label="Ders" options={d.scopes.map(s => ({ value: s.id, label: s.name }))} value={d.activeScopeId} onChange={setScope} />
          ) : null}
          {summary ? (
            <Text variant="small" tone="muted">
              Listede {summary.inPool} konu · 30 günden fazla {summary.overThirtyDays}
              {summary.longestDays !== null ? ` · en uzun ara ${summary.longestDays} gün` : ''}
            </Text>
          ) : null}
          {pool.length === 0 ? (
            <EmptyState
              icon={{ ios: 'checkmark.shield', android: 'verified_user' }}
              title="Şu an tekrar bekleyen konu yok"
              description="Ya bu derste henüz onaylanmış çalışman yok ya da bütün konularda açık çalışman var. İkisi de sorun değil."
            />
          ) : (
            pool.map(row => {
              const bookId = d.bookIdsByTopic.get(row.topicId)?.[0] ?? null
              const amount = contactAmountLabel(row)
              return (
                <View key={row.topicId} style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
                  <View style={styles.head}>
                    <Text style={[styles.flex, { fontWeight: '600' }]}>{row.topicName}</Text>
                    <Text variant="caption" style={{ color: c[PRIORITY_TONE[row.priority]], fontWeight: '600' }}>
                      {PRIORITY_LABEL[row.priority]}
                    </Text>
                  </View>
                  <Text variant="small" tone="muted">
                    Son çalışman {row.daysSinceContact} gün önce{amount ? ` · ${amount}` : ''}
                  </Text>
                  {bookId && row.bookTitles.length > 0 ? (
                    <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/kitap', params: { id: bookId } })}>
                      <Text variant="small" tone="primary">
                        {row.bookTitles[0]} haritasına git
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              )
            })
          )}
        </View>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  block: { gap: space[3] },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space[3], gap: space[1] },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space[2] },
  flex: { flex: 1 },
})
