import { Pressable, StyleSheet, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { useLargeText } from './action-row'
import { Text } from './text'

/** Sekme benzeri seçim (2–4 seçenek). Büyük yazıda alt alta: dar bölmede sözcük bölünmesin. */
export function SegmentedControl<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  const { c } = useTheme()
  const large = useLargeText()
  return (
    <View key={String(large)} accessibilityRole="tablist" accessibilityLabel={label} style={[styles.wrap, !large && styles.row, { backgroundColor: c.muted }]}>
      {options.map(o => {
        const on = o.value === value
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            hitSlop={{ top: 3, bottom: 3 }}
            onPress={() => {
              if (on) return
              void Haptics.selectionAsync()
              onChange(o.value)
            }}
            style={[styles.item, !large && styles.flex, on && { backgroundColor: c.card }]}
          >
            <Text variant="small" numberOfLines={2} style={{ textAlign: 'center', fontWeight: on ? '700' : '500', color: on ? c.foreground : c.mutedForeground }}>
              {o.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { padding: 3, borderRadius: radius.lg, gap: 3 },
  row: { flexDirection: 'row' },
  flex: { flex: 1 },
  item: { minHeight: MIN_TOUCH - 6, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, paddingHorizontal: space[2] },
})
