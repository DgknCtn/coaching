import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { radius, space, useTheme } from '@/theme/tokens'
import { Text } from './text'

// Kısa bildirim (web'deki sonner'ın karşılığı). Ekran okuyucuya duyurulur.
type Toast = { kind: 'success' | 'error'; message: string; id: number }
let listener: ((t: Toast | null) => void) | null = null
let seq = 0

function show(kind: Toast['kind'], message: string) {
  listener?.({ kind, message, id: ++seq })
}
export const toast = { success: (m: string) => show('success', m), error: (m: string) => show('error', m) }

export function ToastHost() {
  const [current, setCurrent] = useState<Toast | null>(null)
  const insets = useSafeAreaInsets()
  const { c } = useTheme()
  useEffect(() => {
    listener = setCurrent
    return () => {
      listener = null
    }
  }, [])
  useEffect(() => {
    if (!current) return
    const t = setTimeout(() => setCurrent(null), 2_800)
    return () => clearTimeout(t)
  }, [current])
  if (!current) return null
  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + space[2] }]}>
      <View
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        style={[styles.toast, { backgroundColor: current.kind === 'error' ? c.destructive : c.foreground }]}
      >
        <Text variant="small" style={{ color: c.background, fontWeight: '600' }}>
          {current.message}
        </Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space[4], right: space[4], alignItems: 'center' },
  toast: { paddingHorizontal: space[4], paddingVertical: space[3], borderRadius: radius.xl, maxWidth: 480 },
})
