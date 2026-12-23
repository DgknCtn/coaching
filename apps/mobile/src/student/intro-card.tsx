import { useEffect, useState } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { PROMPT_DISMISSED } from '@/features/notification-prompt'
import { usePushPermission } from '@/features/notifications-screen'
import { prefs } from '@/lib/prefs'

// İLK KULLANIM KARTLARI (docs/mobil-ux-plan.md §5.4, §5.5): hoş geldin, ipucu
// ve bildirim izni üst üste gösterilmez, oturum başına en çok biri çıkar.

export type Intro = 'welcome' | 'tips' | 'push'

/** Bu oturumun kartı: kapatılsa da yerine başkası gelmez. */
let ofSession: Intro | null = null
/** Oturum kapanınca (ve testte) baştan seçilir. */
export const forgetIntro = () => {
  ofSession = null
}

/** `acorns`: teslim sayısı. Bildirim izni ilk çalışma bitince istenir, daha önce değil. */
export function useIntro(acorns: number | undefined): Intro | null {
  const [permission] = usePushPermission()
  const [intro, setIntro] = useState(ofSession)
  const askPush = permission === 'undetermined' && (acorns ?? 0) > 0
  useEffect(() => {
    if (ofSession) return
    let alive = true
    void (async () => {
      const [welcomed, tipped, dismissed] = await Promise.all([prefs.welcomeSeen(), prefs.tipsSeen(), AsyncStorage.getItem(PROMPT_DISMISSED)])
      if (!alive || ofSession) return
      ofSession = !welcomed ? 'welcome' : !tipped ? 'tips' : askPush && dismissed !== '1' ? 'push' : null
      setIntro(ofSession)
    })()
    return () => {
      alive = false
    }
  }, [askPush])
  return intro
}
