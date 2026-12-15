import { Pressable, StyleSheet, View } from 'react-native'
import { radius, space, useTheme, type Tone } from '@/theme/tokens'
import { Icon, type IconName } from './icon'
import { Text } from './text'

const ICONS: Record<Tone, IconName> = {
  info: { ios: 'info.circle', android: 'info' },
  success: { ios: 'checkmark.circle', android: 'check_circle' },
  warning: { ios: 'exclamationmark.triangle', android: 'warning' },
  destructive: { ios: 'xmark.octagon', android: 'error' },
}

/** Sayfa üstü bant: çevrimdışı, bakım, erişim, bekleyen işlem. */
export function Banner({ tone = 'info', title, message, action }: { tone?: Tone; title?: string; message: string; action?: { label: string; onPress: () => void } }) {
  const { c } = useTheme()
  const fg = c[`${tone}Foreground`]
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.wrap, { backgroundColor: c[`${tone}Subtle`] }]}>
      <Icon name={ICONS[tone]} size={20} color={`${tone}Foreground`} />
      <View style={styles.text}>
        {title ? <Text variant="small" style={{ color: fg, fontWeight: '700' }}>{title}</Text> : null}
        <Text variant="small" style={{ color: fg }}>
          {message}
        </Text>
      </View>
      {action ? (
        <Pressable accessibilityRole="button" onPress={action.onPress} hitSlop={12}>
          <Text variant="small" style={{ color: fg, fontWeight: '700', textDecorationLine: 'underline' }}>
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: space[3], padding: space[3], borderRadius: radius.lg },
  text: { flex: 1, gap: 2 },
})
