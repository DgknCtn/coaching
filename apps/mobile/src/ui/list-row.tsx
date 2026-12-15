import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { MIN_TOUCH, space, useTheme } from '@/theme/tokens'
import { Icon } from './icon'
import { Text } from './text'

/** Liste satırı: solda simge/avatar, başlık + alt satır, sağda değer ya da ok. */
export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  onPress,
  chevron = !!onPress,
  accessibilityHint,
}: {
  title: string
  subtitle?: string
  leading?: ReactNode
  trailing?: ReactNode
  onPress?: () => void
  chevron?: boolean
  accessibilityHint?: string
}) {
  const { c } = useTheme()
  const body = (
    <>
      {leading}
      <View style={styles.text}>
        <Text style={{ fontWeight: '600' }} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="small" tone="muted" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {typeof trailing === 'string' ? <Text tone="muted">{trailing}</Text> : trailing}
      {chevron ? <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} size={16} color="mutedForeground" /> : null}
    </>
  )
  if (!onPress) return <View style={styles.row}>{body}</View>
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.muted : 'transparent' }]}
    >
      {body}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: { minHeight: MIN_TOUCH + 8, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[2], paddingHorizontal: space[3] },
  text: { flex: 1, gap: 2 },
})
