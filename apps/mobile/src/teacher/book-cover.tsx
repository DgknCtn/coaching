import { StyleSheet, View } from 'react-native'
import { subjectTone } from '@iz/shared/subject-tone'
import { radius, shadows, subjectColors, useTheme } from '@/theme/tokens'

/** Küçük kitap kapağı: dersin rengi ve sırt çizgisi. Bilgi taşımaz; ad ve ders yanında yazılı. */
export function BookCover({ subject }: { subject: string | null }) {
  const { scheme } = useTheme()
  return (
    <View style={[styles.cover, { backgroundColor: subjectColors[scheme][subjectTone(subject)] }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.spine} />
      <View style={styles.title} />
    </View>
  )
}

const styles = StyleSheet.create({
  cover: { width: 36, height: 48, borderRadius: radius.sm, borderCurve: 'continuous', overflow: 'hidden', boxShadow: shadows.card },
  spine: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5, backgroundColor: 'rgba(0,0,0,0.18)' },
  title: { position: 'absolute', left: 11, right: 6, top: 11, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.75)' },
})
