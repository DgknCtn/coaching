import { Platform, StyleSheet } from 'react-native'
import * as Haptics from 'expo-haptics'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { shadows, space, useTheme } from '@/theme/tokens'
import { Icon, type IconName } from './icon'
import { PressableScale } from './pressable-scale'

const SIZE = 58
/** Son satır düğmenin altında kalmasın: kaydırılan içeriğin altına bu pay bırakılır. */
export const FAB_SPACE = SIZE + space[4] * 2

/** Yüzen eylem düğmesi (başparmak bölgesi, sağ alt). */
export function Fab({ label, icon, onPress }: { label: string; icon: IconName; onPress: () => void }) {
  const { c } = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        void Haptics.selectionAsync()
        onPress()
      }}
      style={[styles.fab, { backgroundColor: c.primary, bottom: (Platform.OS === 'ios' ? insets.bottom : 0) + space[4] }]}
    >
      <Icon name={icon} size={26} color="primaryForeground" />
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: space[5],
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: shadows.raised,
  },
})
