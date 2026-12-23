import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { MIN_TOUCH, space, useTheme } from '@/theme/tokens'
import { useLargeText } from './action-row'
import { Arrow } from './icon'
import { Text } from './text'

/** Liste satırı: solda simge/avatar, başlık + alt satır, sağda değer ya da ok. */
export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  onPress,
  arrow = onPress ? 'right' : null,
  role = 'button',
  tone,
  accessibilityLabel = subtitle ? `${title}. ${subtitle}` : title,
  accessibilityHint,
}: {
  title: string
  subtitle?: string
  leading?: ReactNode
  trailing?: ReactNode
  onPress?: () => void
  arrow?: 'right' | 'out' | null
  role?: 'button' | 'link'
  tone?: 'destructive'
  accessibilityLabel?: string
  accessibilityHint?: string
}) {
  const { c } = useTheme()
  const lines = useLargeText() ? undefined : 2
  const body = (
    <>
      {leading}
      <View style={styles.text}>
        <Text tone={tone} style={{ fontWeight: '600' }} numberOfLines={lines}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="small" tone="muted" numberOfLines={lines}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {typeof trailing === 'string' ? <Text tone="muted">{trailing}</Text> : trailing}
      {arrow ? <Arrow to={arrow} /> : null}
    </>
  )
  if (!onPress) return <View style={styles.row}>{body}</View>
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.muted : 'transparent' }]}
    >
      {body}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: { minHeight: MIN_TOUCH + 8, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[2], paddingHorizontal: space[4] },
  text: { flex: 1, gap: 2 },
})
