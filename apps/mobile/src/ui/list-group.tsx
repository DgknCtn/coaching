import { Children, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { space, useTheme } from '@/theme/tokens'
import { Card } from './card'
import { Text } from './text'

/** Gruplu liste: başlık kartın üstünde, satırlar (ListRow) tek kartta, aralarında ince çizgi. */
export function ListGroup({ title, children }: { title?: string; children: ReactNode }) {
  const { c } = useTheme()
  return (
    <View style={styles.group}>
      {title ? (
        <Text variant="small" tone="muted" accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
      ) : null}
      <Card padded={false}>
        {Children.toArray(children).map((row, i) => (
          <View key={i}>
            {i > 0 ? <View testID="ayrac" style={[styles.line, { backgroundColor: c.border }]} /> : null}
            {row}
          </View>
        ))}
      </Card>
    </View>
  )
}

const styles = StyleSheet.create({
  group: { gap: space[2] },
  title: { fontWeight: '600', paddingHorizontal: space[1] },
  line: { height: StyleSheet.hairlineWidth, marginLeft: space[4] },
})
