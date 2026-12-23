import { useEffect, useState, useSyncExternalStore } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { radius, space, useTheme } from '@/theme/tokens'
import { Text } from './text'
import { WindowOverlay } from './window-overlay'

// Kısa bildirim (web'deki sonner'ın karşılığı). Ekran okuyucuya duyurulur.
// `toast.undo`: yıkıcı işlemden sonra 5 sn "Geri al" (mobile-app-plan §1.5).
type Toast = { kind: 'success' | 'error'; message: string; id: number; undo?: () => void }

let current: Toast | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let seq = 0
/** Açık balon yerleri; bildirim en son açılanda görünür (kök, üstünde alt sayfa). */
let hosts: object[] = []
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

function set(next: Toast | null) {
  clearTimeout(timer)
  current = next
  if (next) timer = setTimeout(() => set(null), next.undo ? 5_000 : 2_800)
  emit()
}
export const toast = {
  success: (message: string) => set({ kind: 'success', message, id: ++seq }),
  error: (message: string) => set({ kind: 'error', message, id: ++seq }),
  undo: (message: string, undo: () => void) => set({ kind: 'success', message, id: ++seq, undo }),
}

export function ToastHost() {
  const [host] = useState(() => ({}))
  const insets = useSafeAreaInsets()
  const { c } = useTheme()
  const shown = useSyncExternalStore(subscribe, () => (hosts.at(-1) === host ? current : null))
  useEffect(() => {
    hosts = [...hosts, host]
    emit()
    return () => {
      hosts = hosts.filter(h => h !== host)
      emit()
    }
  }, [host])
  if (!shown) return null
  return (
    <WindowOverlay>
      <View pointerEvents={shown.undo ? 'box-none' : 'none'} style={[styles.wrap, { top: insets.top + space[2] }]}>
        <View
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          style={[styles.toast, { backgroundColor: shown.kind === 'error' ? c.destructive : c.foreground }]}
        >
          <Text variant="small" style={{ color: c.background, fontWeight: '600', flexShrink: 1 }}>
            {shown.message}
          </Text>
          {shown.undo ? (
            <Pressable
              accessibilityRole="button"
              hitSlop={12}
              onPress={() => {
                set(null)
                shown.undo?.()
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
