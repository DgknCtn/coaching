import type { ReactNode } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import { space } from '@/theme/tokens'

// DÜĞME SATIRI (P10d, plan §13 "gerekirse dikey yığına geçiş"). Normal
// yazıda öğeler yan yana, eşit genişlikte; büyük yazıda (ölçek ≥ 1,5) alt
// alta. Alt alta düzende öğe `flex` taşımaz: yüksekliği belirsiz kapta
// flex: 1 öğeyi sıfır yüksekliğe çökertirdi.
export const LARGE_TEXT_SCALE = 1.5

export function useLargeText() {
  return useWindowDimensions().fontScale >= LARGE_TEXT_SCALE
}

export function ActionRow({ children }: { children: ReactNode }) {
  return <View style={useLargeText() ? styles.col : styles.row}>{children}</View>
}

export function ActionItem({ children }: { children: ReactNode }) {
  return <View style={useLargeText() ? undefined : styles.item}>{children}</View>
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  col: { gap: space[2] },
  item: { flex: 1 },
})
