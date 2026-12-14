import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable'
import * as Haptics from 'expo-haptics'
import { MIN_TOUCH, space, useTheme, type Tone } from '@/theme/tokens'
import { Text } from './text'

export type SwipeAction = { label: string; tone?: Tone | 'primary'; onPress: () => void }

// Kaydırma eylemleri her zaman başka bir yoldan da yapılabilir olmalı
// (ekran okuyucu: accessibilityActions). Kaydırma yalnız kısayol.
export function SwipeableRow({ children, actions, label }: { children: ReactNode; actions: SwipeAction[]; label: string }) {
  const { c } = useTheme()
  const colorOf = (t: SwipeAction['tone']) => (t === 'primary' || !t ? c.primary : c[t])
  return (
    <View
      accessible
      accessibilityLabel={label}
      accessibilityActions={actions.map(a => ({ name: a.label, label: a.label }))}
      onAccessibilityAction={e => actions.find(a => a.label === e.nativeEvent.actionName)?.onPress()}
    >
      <Swipeable
        friction={2}
        rightThreshold={40}
        renderRightActions={(_p, _d, methods) => (
          <View style={styles.actions}>
            {actions.map(a => (
              <Pressable
                key={a.label}
                accessibilityRole="button"
                onPress={() => {
                  void Haptics.selectionAsync()
                  methods.close()
                  a.onPress()
                }}
                style={[styles.action, { backgroundColor: colorOf(a.tone) }]}
              >
                <Text variant="small" style={[styles.actionText, { color: c.primaryForeground }]}>
                  {a.label}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      >
        <View style={{ backgroundColor: c.card }}>{children}</View>
      </Swipeable>
    </View>
  )
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row' },
  action: { minWidth: 84, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[3] },
  actionText: { fontWeight: '600' },
})
