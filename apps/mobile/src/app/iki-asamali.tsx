import { useState } from 'react'
import { usePreventScreenCapture } from 'expo-screen-capture'

import { useAuth } from '@/auth/session'
import { Button } from '@/ui/button'
import { PinInput } from '@/ui/pin-input'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'

// İKİ AŞAMALI DOĞRULAMA (mobile-app-plan §4.3). Web'in /iki-asamali sayfasıyla
// aynı kural: doğrulayıcı kurmuş hesap aal2 olmadan panele geçmez. Doğrulayıcıya
// erişemeyen kullanıcı için çıkış yolu var.
export default function TwoFactor() {
  usePreventScreenCapture()
  const { verifyMfa, signOut } = useAuth()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()

  async function verify(value: string) {
    if (busy) return
    setBusy(true)
    setError(undefined)
    const res = await verifyMfa(value)
    setBusy(false)
    if (res.error) {
      setError(res.error)
      setCode('')
    }
  }

  return (
    <Screen center>
      <Text variant="heading" accessibilityRole="header">
        İki aşamalı doğrulama
      </Text>
      <Text tone="muted">Hesabınızda doğrulayıcı açık. Doğrulayıcı uygulamadaki 6 haneli kodu girin.</Text>
      <PinInput label="Doğrulama kodu" value={code} onChange={setCode} secure={false} error={error} onComplete={v => void verify(v)} />
      <Button label="Doğrula" loading={busy} disabled={code.length !== 6} onPress={() => void verify(code)} />
      <Button label="Çıkış yap" variant="ghost" onPress={() => void signOut()} />
    </Screen>
  )
}
