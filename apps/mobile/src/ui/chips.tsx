import { Pressable, StyleSheet, View } from 'react-native'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Text } from './text'

// Tek seçimli düğme grubu (web'deki seçim kutularının dokunmatik karşılığı).
export function Chips<T extends string>({
  label,
  options,
  value,
  onChange,
  allowClear = false,
}: {
  label: string
  /** `spoken`: kısaltmanın ekran okuyucudaki tam hâli ("Çar" → "Çarşamba"). */
  options: { value: T; label: string; spoken?: string }[]
  value: T | null
  onChange: (v: T | null) => void
  allowClear?: boolean
}) {
  const { c } = useTheme()
  return (
    <View style={styles.wrap}>
      <Text variant="small" style={{ fontWeight: '600' }}>
        {label}
      </Text>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map(o => {
          const on = o.value === value
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={o.spoken}
              onPress={() => onChange(on && allowClear ? null : o.value)}
              style={[styles.chip, { borderColor: on ? c.primary : c.border, backgroundColor: on ? c.muted : c.card }]}
            >
              <Text variant="small" style={on ? { color: c.primary, fontWeight: '600' } : undefined}>
                {o.label}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: space[2] },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  chip: { minHeight: MIN_TOUCH, justifyContent: 'center', borderWidth: 1, borderRadius: radius.chip, paddingHorizontal: space[3] },
})
