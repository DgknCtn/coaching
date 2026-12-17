import type { ReactNode } from 'react'
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { radius, space, useTheme } from '@/theme/tokens'
import { Text } from './text'

// ALT SAYFA (sheet). iOS'ta yerel pageSheet (aşağı çekerek kapanır),
// Android'de alttan kayan panel + geri tuşu ile kapanır.
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const { c } = useTheme()
  const insets = useSafeAreaInsets()
  const ios = Platform.OS === 'ios'
  return (
    <Modal
      visible={visible}
      onRequestClose={onClose}
      animationType="slide"
      presentationStyle={ios ? 'pageSheet' : 'overFullScreen'}
      transparent={!ios}
    >
      <View style={[styles.root, !ios && styles.dim]}>
        {!ios ? <Pressable style={styles.flex} accessibilityRole="button" accessibilityLabel="Kapat" onPress={onClose} /> : null}
        <View style={[styles.panel, { backgroundColor: c.background, paddingBottom: insets.bottom + space[4] }, ios && styles.flex]}>
          <View style={styles.header}>
            <Text variant="title" accessibilityRole="header" style={styles.flex}>
              {title}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Kapat" hitSlop={12} onPress={onClose}>
              <Text tone="primary" style={{ fontWeight: '600' }}>
                Kapat
              </Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  dim: { backgroundColor: 'rgba(0,0,0,0.4)' },
  flex: { flex: 1 },
  panel: { borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, maxHeight: '90%' },
  header: { flexDirection: 'row', alignItems: 'center', padding: space[5], paddingBottom: space[3] },
  content: { paddingHorizontal: space[5], gap: space[3] },
})
