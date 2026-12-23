import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { radius, space, useTheme } from '@/theme/tokens'

/** Yazışma balonu. Destek ekibinin sözü soluk yüzeyde, karşı tarafınki kart yüzeyinde. */
export function Bubble({ side, muted, children }: { side: 'left' | 'right'; muted?: boolean; children: ReactNode }) {
  const { c, surface } = useTheme()
  return (
    <View style={[surface, styles.bubble, muted && { backgroundColor: c.muted, boxShadow: undefined }, { alignSelf: side === 'left' ? 'flex-start' : 'flex-end' }]}>
      {children}
    </View>
  )
}

const styles = StyleSheet.create({ bubble: { maxWidth: '88%', borderRadius: radius.chip, padding: space[3], gap: 2 } })
