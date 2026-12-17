import { StyleSheet, View } from 'react-native'
import { formatDateTimeTr } from '@iz/shared/format'
import { useCalendarStatus, useConnectCalendar, useDisconnectCalendar, useSyncCalendar } from './calendar-queries'
import { radius, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Text } from '@/ui/text'

/** Ayarlar › Google Takvim. Yapılandırılmamışsa hiç çizilmez (web ile aynı). */
export function CalendarCard() {
  const { c } = useTheme()
  const q = useCalendarStatus()
  const connect = useConnectCalendar()
  const sync = useSyncCalendar()
  const disconnect = useDisconnectCalendar()
  if (!q.data?.configured) return null
  const conn = q.data.connection

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={{ fontWeight: '600' }} accessibilityRole="header">
        Google Takvim
      </Text>
      {conn ? (
        <>
          <Text variant="small">{conn.email ?? 'Bağlı hesap'}</Text>
          <Text variant="caption" tone="muted">
            {conn.lastSyncedAt ? `Son eşitleme: ${formatDateTimeTr(conn.lastSyncedAt)}` : 'Henüz eşitlenmedi.'}
          </Text>
          {conn.lastError ? (
            <Text variant="caption" tone="destructive">
              {conn.lastError}
            </Text>
          ) : null}
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button label="Şimdi eşitle" variant="secondary" loading={sync.isPending} onPress={() => sync.mutate(null)} />
            </View>
            <View style={styles.flex}>
              <Button label="Bağlantıyı kaldır" variant="ghost" loading={disconnect.isPending} onPress={() => disconnect.mutate(null)} />
            </View>
          </View>
          <Text variant="caption" tone="muted">
            Takvim seçimi ve etkinlik eşleştirme web&apos;deki Ayarlar ekranında.
          </Text>
        </>
      ) : (
        <>
          <Text variant="small" tone="muted">
            Google Takviminizdeki dersler İZ görüşmeleriyle eşleşir. Google yalnız okuma izni ister; giriş sistem tarayıcısında yapılır.
          </Text>
          <Button label="Google Takvimi bağla" loading={connect.isPending} onPress={() => connect.mutate(null)} />
        </>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[3] },
  row: { flexDirection: 'row', gap: space[2] },
  flex: { flex: 1 },
})
