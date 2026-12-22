import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AppState, StyleSheet, View } from 'react-native'
import * as LocalAuthentication from 'expo-local-authentication'

import { useAuth } from '@/auth/session'
import { prefs } from '@/lib/prefs'
import { space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Text } from '@/ui/text'
import { WindowOverlay } from '@/ui/window-overlay'

// BİYOMETRİK KİLİT (isteğe bağlı, docs/mobile-plan.md §3.3).
//
// Oturumun yerine geçmez: oturum zaten güvenli depoda. Kilit, açık
// oturumu telefonu eline alan başkasından korur. Uygulama ön plana her
// dönüşte (ve soğuk açılışta) Face ID / parmak izi ister; işletim
// sisteminin cihaz şifresine düşme seçeneği açıktır. Üç başarısız
// denemeden sonra çıkış yapıp yeniden giriş önerilir. Biyometrik veri
// cihazdan çıkmaz; İZ ona erişemez.
//
// PLATFORM YÖNETİCİSİNDE ZORUNLU (P8, plan §8): tercihten bağımsız açılır.

const MAX_ATTEMPTS = 3

export async function biometricAvailable(): Promise<boolean> {
  return (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync())
}

export async function confirmBiometric(promptMessage: string): Promise<boolean> {
  const res = await LocalAuthentication.authenticateAsync({
    promptMessage,
    cancelLabel: 'Vazgeç',
    fallbackLabel: 'Cihaz şifresini kullan',
  })
  return res.success
}

export function BiometricLock({ children }: { children: ReactNode }) {
  const { state, signOut } = useAuth()
  const { c } = useTheme()
  const signedIn = state.status === 'signedIn'
  const forced = state.status === 'signedIn' && !!state.isAdmin
  const [locked, setLocked] = useState(false)
  const [failed, setFailed] = useState(0)
  const wasBackground = useRef(false)

  const lockIfEnabled = useCallback(async () => {
    if (signedIn && (forced || (await prefs.biometricLock())) && (await biometricAvailable())) setLocked(true)
  }, [signedIn, forced])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- setLocked await'ten SONRA çalışır (eşzamanlı değil).
    void lockIfEnabled()
  }, [lockIfEnabled])

  useEffect(() => {
    const sub = AppState.addEventListener('change', s => {
      if (s === 'background') wasBackground.current = true
      if (s === 'active' && wasBackground.current) {
        wasBackground.current = false
        void lockIfEnabled()
      }
    })
    return () => sub.remove()
  }, [lockIfEnabled])

  const unlock = useCallback(async () => {
    if (await confirmBiometric('İZ kilidini açın')) {
      setLocked(false)
      setFailed(0)
    } else {
      setFailed(n => n + 1)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- unlock biyometrik onayı bekler; durum sonra değişir.
    if (locked && failed === 0) void unlock()
  }, [locked, failed, unlock])

  return (
    <View style={styles.root}>
      {children}
      {locked && signedIn ? (
        <WindowOverlay modal>
          <View style={[StyleSheet.absoluteFill, styles.overlay, { backgroundColor: c.background }]} accessibilityViewIsModal>
            <Text variant="heading">İZ kilitli</Text>
            <Text tone="muted" style={styles.center}>
              Devam etmek için kimliğinizi doğrulayın.
            </Text>
            {failed < MAX_ATTEMPTS ? (
              <Button label="Kilidi aç" onPress={() => void unlock()} />
            ) : (
              <Button
                label="Çıkış yap ve yeniden giriş yap"
                variant="secondary"
                onPress={() => {
                  setLocked(false)
                  setFailed(0)
                  void signOut()
                }}
              />
            )}
          </View>
        </WindowOverlay>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  overlay: { alignItems: 'center', justifyContent: 'center', gap: space[4], padding: space[6] },
  center: { textAlign: 'center' },
})
