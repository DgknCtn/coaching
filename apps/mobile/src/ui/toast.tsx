import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { radius, space, useTheme } from '@/theme/tokens'
import { Text } from './text'
import { WindowOverlay } from './window-overlay'

// Kısa bildirim (web'deki sonner'ın karşılığı). Ekran okuyucuya duyurulur.
// `toast.undo`: yıkıcı işlemden sonra 5 sn "Geri al" (mobile-app-plan §1.5).
type Toast = { kind: 'success' | 'error'; message: string; id: number; undo?: () => void }
let listener: ((t: Toast | null) => void) | null = null
let seq = 0

function show(kind: Toast['kind'], message: string, undo?: () => void) {
  listener?.({ kind, message, id: ++seq, undo })
}
export const toast = {
  success: (m: string) => show('success', m),
  error: (m: string) => show('error', m),
  undo: (m: string, onUndo: () => void) => show('success', m, onUndo),
}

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
    const t = setTimeout(() => setCurrent(null), current.undo ? 5_000 : 2_800)
    return () => clearTimeout(t)
  }, [current])
  if (!current) return null
  return (
    <WindowOverlay>
      <View pointerEvents={current.undo ? 'box-none' : 'none'} style={[styles.wrap, { top: insets.top + space[2] }]}>
        <View
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          style={[styles.toast, { backgroundColor: current.kind === 'error' ? c.destructive : c.foreground }]}
        >
          <Text variant="small" style={{ color: c.background, fontWeight: '600', flexShrink: 1 }}>
            {current.message}
          </Text>
          {current.undo ? (
            <Pressable
              accessibilityRole="button"
              hitSlop={12}
              onPress={() => {
                const undo = current.undo
                setCurrent(null)
                undo?.()
              }}
            >
              <Text variant="small" style={{ color: c.background, fontWeight: '700', textDecorationLine: 'underline' }}>
                Geri al
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </WindowOverlay>
  )
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space[4], right: space[4], alignItems: 'center' },
  toast: { flexDirection: 'row', alignItems: 'center', gap: space[4], paddingHorizontal: space[4], paddingVertical: space[3], borderRadius: radius.xl, maxWidth: 480 },
})
