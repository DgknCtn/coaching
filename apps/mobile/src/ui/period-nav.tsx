import { StyleSheet, View } from 'react-native'
import { space } from '@/theme/tokens'
import { IconButton } from './icon-button'
import { Text } from './text'

/** Önceki ve sonraki dönem arasında gezinme: "Aralık 2026", "52. Hafta". */
export function PeriodNav({ label, unit, onShift }: { label: string; unit: 'ay' | 'hafta'; onShift: (by: 1 | -1) => void }) {
  return (
    <View style={styles.row}>
      <IconButton icon={{ ios: 'chevron.left', android: 'chevron_left' }} label={`Önceki ${unit}`} onPress={() => onShift(-1)} />
      <Text style={styles.label} accessibilityLiveRegion="polite">
        {label}
      </Text>
      <IconButton icon={{ ios: 'chevron.right', android: 'chevron_right' }} label={`Sonraki ${unit}`} onPress={() => onShift(1)} />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  label: { flex: 1, textAlign: 'center', fontWeight: '600' },
})
