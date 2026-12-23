import { StyleSheet } from 'react-native'
import { formatFocusMinutes, type FocusReport } from '@iz/shared/focus'
import { FocusWorks } from '@/student/focus-works'
import { space } from '@/theme/tokens'
import { Card } from '@/ui/card'
import { Text } from '@/ui/text'

/** Öğrencinin kendi kaydettiği süre: ne kadar ve neye. Kayıt yoksa çizilmez. */
export function StudyTime({ report }: { report: FocusReport | null | undefined }) {
  if (!report || report.sessions === 0) return null
  return (
    <Card style={styles.card}>
      <Text variant="title" accessibilityRole="header">
        Çalışma süresi
      </Text>
      <Text tone="muted">{`Son 7 gün: ${formatFocusMinutes(report.minutes)}, ${report.activeDays} gün. Öğrencinin kendi kaydı.`}</Text>
      <FocusWorks works={report.works} />
    </Card>
  )
}

const styles = StyleSheet.create({ card: { gap: space[3] } })
