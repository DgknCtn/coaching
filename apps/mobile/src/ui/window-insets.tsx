import type { ReactNode } from 'react'
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context'

/**
 * `Modal` içindeki güvenli alan. iOS'ta sekmedeki ekranın alt payı sekme
 * çubuğunu da sayar; çubuğun üstüne açılan pencerede bu boş yer kalırdı.
 */
export function WindowInsets({ children }: { children: ReactNode }) {
  return <SafeAreaProvider initialMetrics={initialWindowMetrics}>{children}</SafeAreaProvider>
}
