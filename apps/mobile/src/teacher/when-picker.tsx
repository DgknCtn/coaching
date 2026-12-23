import { useMemo } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { dayRange, normalizeTime } from './when'

const WEEKDAY = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt']

/** Gün çipleri (yatay) + saat alanı. Değerler: 'YYYY-MM-DD' ve "SS:DD". */
export function WhenPicker({
  day,
  time,
  onDay,
  onTime,
  back = 7,
  ahead = 28,
}: {
  day: string | null
  time: string
  onDay: (d: string) => void
  onTime: (t: string) => void
  back?: number
  ahead?: number
}) {
  const { c } = useTheme()
  const days = useMemo(() => dayRange(back, ahead), [back, ahead])
  const timeError = time.trim() && !normalizeTime(time) ? 'Saati SS:DD biçiminde girin (ör. 18:30).' : null
  return (
    <View style={styles.wrap}>
      <Text variant="small" style={{ fontWeight: '600' }}>
        Gün
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days} accessibilityRole="radiogroup" accessibilityLabel="Gün">
        {days.map(d => {
          const on = d === day
          return (
            <Pressable
              key={d}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${WEEKDAY[new Date(`${d}T12:00:00Z`).getUTCDay()]} ${d.slice(8, 10)}.${d.slice(5, 7)}`}
              onPress={() => onDay(d)}
              style={[styles.day, { borderColor: on ? c.primary : c.border, backgroundColor: on ? c.muted : 'transparent' }]}
            >
              <Text variant="caption">{WEEKDAY[new Date(`${d}T12:00:00Z`).getUTCDay()]}</Text>
              <Text variant="small" style={on ? { color: c.primary, fontWeight: '600' } : undefined}>
                {d.slice(8, 10)}.{d.slice(5, 7)}
              </Text>
            </Pressable>
          )
        })}
      </ScrollView>
      <TextField label="Saat" value={time} onChangeText={onTime} placeholder="18:30" keyboardType="numbers-and-punctuation" maxLength={5} error={timeError} />
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: space[2] },
  days: { gap: space[2] },
  day: { minWidth: MIN_TOUCH + 8, minHeight: MIN_TOUCH + 8, borderWidth: 1, borderRadius: radius.chip, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[2] },
})
