import { StyleSheet, View } from 'react-native'
import { radius, space, useTheme, type Tone } from '@/theme/tokens'
import { Text } from './text'

/** Durum rozeti. Renk tek başına bilgi taşımaz: metin her zaman var (§13). */
export function Badge({ label, tone = 'info' }: { label: string; tone?: Tone | 'neutral' }) {
  const { c } = useTheme()
  const bg = tone === 'neutral' ? c.muted : c[`${tone}Subtle`]
  const fg = tone === 'neutral' ? c.mutedForeground : c[`${tone}Foreground`]
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text variant="caption" style={{ color: fg, fontWeight: '600' }}>
        {label}
      </Text>
    </View>
  )
}

/** Sekme/simge üstü sayı (99+). Sıfırsa görünmez. */
export function CountBadge({ count, label }: { count: number; label: string }) {
  const { c } = useTheme()
  if (count <= 0) return null
  return (
    <View style={[styles.count, { backgroundColor: c.destructive }]} accessibilityLabel={`${count} ${label}`}>
      <Text variant="caption" style={{ color: c.primaryForeground, fontWeight: '700' }}>
        {count > 99 ? '99+' : count}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', paddingHorizontal: space[2], paddingVertical: 2, borderRadius: radius.full },
  // minHeight: büyük yazıda sayı kesilmesin (P10d).
  count: { minWidth: 20, minHeight: 20, paddingHorizontal: 5, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
})
