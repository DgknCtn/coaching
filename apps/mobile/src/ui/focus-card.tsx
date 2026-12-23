import type { ReactNode } from 'react'
import { StyleSheet, View, type ViewProps } from 'react-native'
import { radius, space, useTheme } from '@/theme/tokens'
import { Button } from './button'
import { Text } from './text'

/**
 * Ekranın tek ana işi: dolu renkli kart (docs/mobil-ux-plan.md §4.3).
 * Bir ekranda en çok bir tane; ikincisi ilkini de sıradanlaştırır.
 */
export function FocusCard({
  value,
  title,
  description,
  action,
  children,
  style,
  ...rest
}: ViewProps & {
  /** Büyük sayı: "5". Cümle onunla başlar, birlikte okunur. */
  value?: string
  title: string
  description?: string
  action?: { label: string; onPress: () => void; loading?: boolean }
  children?: ReactNode
}) {
  const { c } = useTheme()
  const color = c.celebrateForeground
  return (
    <View style={[styles.card, { backgroundColor: c.celebrate }, style]} {...rest}>
      <View accessible accessibilityLabel={[value, title].filter(Boolean).join(' ') + (description ? `. ${description}` : '')} style={styles.text}>
        {value ? (
          <Text variant="hero" style={[styles.value, { color }]}>
            {value}
          </Text>
        ) : null}
        <Text variant="title" style={{ color }}>
          {title}
        </Text>
        {description ? (
          <Text variant="small" style={{ color }}>
            {description}
          </Text>
        ) : null}
      </View>
      {children}
      {action ? <Button variant="onBrand" label={action.label} loading={action.loading} onPress={action.onPress} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderCurve: 'continuous', padding: space[5], gap: space[4] },
  text: { gap: space[1] },
  value: { fontVariant: ['tabular-nums'] },
})
