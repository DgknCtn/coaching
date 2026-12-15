import { useState } from 'react'
import { router } from 'expo-router'

import { api } from '@/lib/api'
import { Banner } from '@/ui/banner'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'

// ŞİFREMİ UNUTTUM (öğretmen/admin · mobile-app-plan §4.3). Sunucu web ile
// aynı çekirdeği kullanır (/api/mobile/auth/password-reset): yanıt adres
// kayıtlı olsun olmasın aynı. E-postadaki bağlantı şimdilik web'de yeni
// şifre sayfasını açar; uygulamaya dönüş Universal Links ile (P11).
export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  async function submit() {
    setBusy(true)
    setError(null)
    const res = await api('/api/mobile/auth/password-reset', { body: { email: email.trim() } })
    setBusy(false)
    if (!res.ok) return setError(res.error)
    setSent(true)
  }

  return (
    <Screen>
      <Button label="‹ Girişe dön" variant="ghost" onPress={() => router.back()} />
      <Text variant="heading" accessibilityRole="header">
        Şifremi unuttum
      </Text>
      {sent ? (
        <>
          <Banner
            tone="success"
            message="Bu adres kayıtlıysa şifre sıfırlama bağlantısı gönderildi. Gelen kutunuzu (ve istenmeyen klasörünü) kontrol edin."
          />
          <Button label="Girişe dön" onPress={() => router.back()} />
        </>
      ) : (
        <>
          <Text tone="muted">Hesabınızın e-posta adresini yazın; yeni şifre belirlemeniz için bağlantı gönderelim.</Text>
          <TextField
            label="E-posta"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            error={error}
            returnKeyType="send"
            onSubmitEditing={() => void submit()}
          />
          <Button label="Bağlantı gönder" loading={busy} disabled={!email.includes('@')} onPress={() => void submit()} />
        </>
      )}
    </Screen>
  )
}
