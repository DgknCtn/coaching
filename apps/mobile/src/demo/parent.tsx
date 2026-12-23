import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { parentWeekLines } from '@iz/shared/parent-week'
import { radius, space, useTheme } from '@/theme/tokens'
import { Card } from '@/ui/card'
import { Icon } from '@/ui/icon'
import { Text } from '@/ui/text'
import { WeekTrail } from '@/ui/week-trail'
import { NAME, PARENT_TRAIL, PARENT_WEEK, PARENT_WEEKS, TODAY } from './data'
import type { DemoStep } from './types'

function Summary() {
  const { line, compare } = parentWeekLines(NAME, PARENT_WEEK)
  return (
    <Card style={{ gap: space[3] }}>
      <Text variant="title">{line}</Text>
      <WeekTrail days={PARENT_TRAIL} today={TODAY} />
      <Text tone="muted">{compare}</Text>
    </Card>
  )
}

const ago = (i: number) => {
  const n = PARENT_WEEKS.length - 1 - i
  return n === 0 ? 'Bu hafta' : n === 1 ? 'Geçen hafta' : `${n} hafta önce`
}

function Weeks() {
  const { c } = useTheme()
  const [on, setOn] = useState(PARENT_WEEKS.length - 1)
  const max = Math.max(...PARENT_WEEKS)
  return (
    <Card style={{ gap: space[3] }}>
      <Text variant="title" accessibilityLiveRegion="polite">
        {ago(on)}: {PARENT_WEEKS[on]} çalışma
      </Text>
      <View style={styles.bars}>
        {PARENT_WEEKS.map((v, i) => (
          <Pressable key={i} accessibilityRole="button" accessibilityState={{ selected: i === on }} accessibilityLabel={`${ago(i)}, ${v} çalışma`} onPress={() => setOn(i)} style={styles.bar}>
            <View style={{ height: `${(v / max) * 100}%`, borderRadius: 4, backgroundColor: c.primary, opacity: i === on ? 1 : 0.28 }} />
          </Pressable>
        ))}
      </View>
    </Card>
  )
}

function Notice() {
  const { c, surface } = useTheme()
  return (
    <View style={[styles.notice, surface]}>
      <View style={[styles.badge, { backgroundColor: c.brandSurface }]}>
        <Icon name={{ ios: 'bell.fill', android: 'notifications' }} size={20} color="primary" />
      </View>
      <View style={{ flex: 1, gap: space[1] }}>
        <Text style={{ fontWeight: '600' }}>Elif’in haftalık özeti hazır</Text>
        <Text variant="small" tone="muted">
          Bu hafta 12 çalışmanın 9’u bitti.
        </Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  bars: { height: 140, flexDirection: 'row', gap: space[1] },
  bar: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: space[3], padding: space[4], borderRadius: radius.lg, borderCurve: 'continuous' },
  badge: { width: 40, height: 40, borderRadius: radius.md, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
})

export const PARENT_STEPS: DemoStep[] = [
  { title: 'Haftayı tek cümlede okuyun', Body: Summary, free: true },
  { title: 'Bir haftaya dokunun', Body: Weeks, free: true },
  { title: 'Özet hazır olunca haber gelir', Body: Notice, free: true },
]
