import { Pressable, StyleSheet } from 'react-native'
import * as Haptics from 'expo-haptics'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { space, useTheme } from '@/theme/tokens'
import { Icon, type IconName } from './icon'

/** Yüzen eylem düğmesi (başparmak bölgesi, sağ alt). */
export function Fab({ label, icon, onPress }: { label: string; icon: IconName; onPress: () => void }) {
  const { c } = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        void Haptics.selectionAsync()
        onPress()
      }}
      style={({ pressed }) => [styles.fab, { backgroundColor: c.primary, bottom: insets.bottom + space[4], opacity: pressed ? 0.85 : 1 }]}
    >
      <Icon name={icon} size={26} color="primaryForeground" />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: space[5],
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
})
