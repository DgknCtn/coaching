import { useEffect, useState } from 'react'
import { AccessibilityInfo } from 'react-native'

/** "Hareketi azalt" açık mı (mobile-app-plan §2.1): açıkken animasyon yok, yalnız opaklık. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    let alive = true
    void AccessibilityInfo.isReduceMotionEnabled().then(v => alive && setReduced(v))
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced)
    return () => {
      alive = false
      sub.remove()
    }
  }, [])
  return reduced
}
