import { Pressable } from 'react-native'
import { router } from 'expo-router'
import { Text } from './text'

/** Sekme içinden açılan ekranlarda geri bağlantısı. */
export function BackLink({ label = 'Geri' }: { label?: string }) {
  if (!router.canGoBack()) return null
  return (
    <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12}>
      <Text tone="primary">‹ {label}</Text>
    </Pressable>
  )
}
