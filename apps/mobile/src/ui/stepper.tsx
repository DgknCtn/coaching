import { StyleSheet, View } from 'react-native'
import { radius, space, useTheme } from '@/theme/tokens'
import { Text } from './text'

/** Çok adımlı formun üst göstergesi: "Adım 2 / 4 · Sınav ve hedef". */
export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  const { c } = useTheme()
  const i = Math.max(0, Math.min(current, steps.length - 1))
  return (
    <View style={styles.wrap} accessibilityRole="header" accessibilityLabel={`Adım ${i + 1} / ${steps.length}: ${steps[i]}`}>
      <View style={styles.bars}>
        {steps.map((s, k) => (
          <View key={s} style={[styles.bar, { backgroundColor: k <= i ? c.primary : c.muted }]} />
        ))}
      </View>
      <Text variant="small" tone="muted">
        Adım {i + 1} / {steps.length} · <Text variant="small" style={{ fontWeight: '600' }}>{steps[i]}</Text>
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: space[2] },
  bars: { flexDirection: 'row', gap: space[1] },
  bar: { flex: 1, height: 4, borderRadius: radius.full },
})
