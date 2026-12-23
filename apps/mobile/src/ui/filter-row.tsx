import { Pressable, ScrollView, StyleSheet } from 'react-native'
import * as Haptics from 'expo-haptics'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Text } from './text'

/**
 * Listenin süzgeci: tek satır, yana kayar, ekranın kenarına kadar uzanır.
 * Formdaki seçimden (Chips) ayrı: seçenek çoğaldıkça listeyi aşağı itmez.
 */
export function FilterRow<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  /** Sayı verilirse `spoken` onun ekran okuyucudaki karşılığıdır ("TYT Fizik, 3 kayıt"). */
  options: { value: T; label: string; count?: number; spoken?: string }[]
  value: T
  onChange: (v: T) => void
}) {
  const { c } = useTheme()
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={styles.bleed}
      contentContainerStyle={styles.row}
    >
      {options.map(o => {
        const on = o.value === value
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={o.spoken ?? o.label}
            onPress={() => {
              if (on) return
              void Haptics.selectionAsync()
              onChange(o.value)
            }}
            style={({ pressed }) => [styles.chip, { borderColor: on ? c.primary : c.border, backgroundColor: on || pressed ? c.muted : c.card }]}
          >
            <Text variant="small" style={on ? { color: c.primary, fontWeight: '600' } : undefined}>
              {o.label}
            </Text>
            {o.count === undefined ? null : (
              <Text variant="small" tone="muted" style={styles.count}>
                {o.count}
              </Text>
            )}
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  bleed: { flexGrow: 0, marginHorizontal: -space[5] },
  row: { gap: space[2], paddingHorizontal: space[5] },
  chip: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: space[2], borderWidth: 1, borderRadius: radius.chip, borderCurve: 'continuous', paddingHorizontal: space[3] },
  count: { fontVariant: ['tabular-nums'] },
})
