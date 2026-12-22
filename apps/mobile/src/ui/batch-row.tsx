import { View } from 'react-native'

import { formatDateTr } from '@iz/shared/format'
import { summarizeBatch, type WorkBatch } from '@iz/shared/work-summary'
import { space } from '@/theme/tokens'
import { Text } from './text'
import { WorkProgress } from './work-progress'

/** Öğretmen ve veli ekranlarında ödev satırı: ad, teslim günü, ortak cümle. */
export function BatchRow({ batch }: { batch: WorkBatch & { title: string | null } }) {
  const title = batch.title ?? 'Ödev'
  return (
    <View style={{ gap: space[2] }}>
      <View style={{ gap: 2 }}>
        <Text style={{ fontWeight: '600' }}>{title}</Text>
        {batch.due_date ? (
          <Text variant="caption" tone="muted">
            Teslim: {formatDateTr(batch.due_date)}
          </Text>
        ) : null}
      </View>
      <WorkProgress label={title} summary={summarizeBatch(batch)} />
    </View>
  )
}
