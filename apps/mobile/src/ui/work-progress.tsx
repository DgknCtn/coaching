import { View } from 'react-native'

import { workSentence, type WorkSummary } from '@iz/shared/work-summary'
import { space } from '@/theme/tokens'
import { ProgressBar } from './progress'
import { Text } from './text'

/** Üç rolün ortak satırı (web-ux-plan §2.0): iki tonlu çubuk ve cümle. */
export function WorkProgress({ summary, label }: { summary: WorkSummary; label: string }) {
  const sentence = workSentence(summary)
  if (!sentence) return null
  return (
    <View style={{ gap: space[2] }}>
      <ProgressBar value={summary.approvedPercent / 100} submitted={summary.submittedPercent / 100} label={`${label} ilerlemesi`} />
      <Text variant="small" tone="muted">
        {sentence}
      </Text>
    </View>
  )
}
