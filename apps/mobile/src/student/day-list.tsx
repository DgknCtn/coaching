import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { Easing, LinearTransition } from 'react-native-reanimated'
import type { DayItems } from '@iz/shared/week-day'
import { space } from '@/theme/tokens'
import { WeekTask, WeekWork } from './week-work'

/** Biten iş daire dolduktan sonra alta iner; ötekiler yerini doldurur. */
const SETTLE = LinearTransition.duration(260).delay(220).easing(Easing.bezier(0.77, 0, 0.175, 1))

export type OpenItem = { kind: 'work' | 'task'; id: string }

/**
 * Günün işleri: ilk açık iş büyük, sonra diğer açıklar, en altta bitenler.
 * `hint`: ilk işin altındaki bir kerelik açıklama.
 */
export function DayList({ items, hint, onOpen, onDone }: { items: DayItems; hint?: ReactNode; onOpen: (item: OpenItem) => void; onDone: () => void }) {
  const rows = [
    ...items.open.cards.map(card => ({ card, id: card.works[0].id })),
    ...items.open.tasks.map(task => ({ task, id: task.id })),
    ...items.done.cards.map(card => ({ card, id: card.works[0].id })),
    ...items.done.tasks.map(task => ({ task, id: task.id })),
  ]
  const hasOpen = items.open.cards.length + items.open.tasks.length > 0
  return (
    <View style={styles.list}>
      {rows.map((row, i) => {
        const now = hasOpen && i === 0
        return (
          <Animated.View key={row.id} layout={SETTLE}>
            {'card' in row ? (
              <WeekWork card={row.card} now={now} onOpen={() => onOpen({ kind: 'work', id: row.id })} onDone={onDone}>
                {now ? hint : null}
              </WeekWork>
            ) : (
              <WeekTask task={row.task} now={now} onOpen={() => onOpen({ kind: 'task', id: row.id })} onDone={onDone} />
            )}
          </Animated.View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({ list: { gap: space[3] } })
