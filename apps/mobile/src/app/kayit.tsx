import { useState } from 'react'
import * as WebBrowser from 'expo-web-browser'
import { usePreventScreenCapture } from 'expo-screen-capture'
import { router } from 'expo-router'

import { useAuth } from '@/auth/session'
import { SITE_URL } from '@/lib/env'
import { ActionItem, ActionRow } from '@/ui/action-row'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'

// HESAP AÇ (docs/mobil-ux-plan.md §5.3): yalnız öğretmen; öğrenci ve velinin
// hesabını öğretmen açar. Kural sunucuda, web formuyla ortak.
export default function SignUp() {
  usePreventScreenCapture('kayit')
  const { signUp } = useAuth()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [verify, setVerify] = useState(false)

  async function submit() {
    setBusy(true)
    setError(null)
    const r = await signUp({ fullName: fullName.trim(), email: email.trim(), password })
    setBusy(false)
    if (r.error) setError(r.error)
    else if (r.needsVerification) setVerify(true)
  }

  if (verify) {
    return (
      <Screen>
        <Text variant="heading" accessibilityRole="header">
          E-postanızı doğrulayın
        </Text>
        <Text>{email.trim()} adresine bir bağlantı gönderdik. Bağlantıya dokunduktan sonra buradan giriş yapın.</Text>
        <Button label="Girişe dön" onPress={() => router.back()} />
      </Screen>
    )
  }

  const legal = (label: string, path: string) => (
    <ActionItem>
      <Button label={label} variant="ghost" onPress={() => void WebBrowser.openBrowserAsync(`${SITE_URL}${path}`)} />
    </ActionItem>
  )
  return (
    <Screen>
      <TextField label="Adınız soyadınız" value={fullName} onChangeText={setFullName} autoCapitalize="words" autoComplete="name" textContentType="name" maxLength={120} />
      <TextField label="E-posta" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="username" maxLength={320} />
      <TextField label="Şifre" testID="kayit-sifre" placeholder="En az 10 karakter" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" maxLength={200} error={error} />
      <Button label="Hesap aç" loading={busy} disabled={!fullName.trim() || !email.trim() || !password} onPress={() => void submit()} />
      <Text variant="small" tone="muted">
        Hesap açarak koşulları kabul etmiş, gizlilik metnini okumuş olursunuz.
      </Text>
      <ActionRow>
        {legal('Koşullar', '/kosullar')}
        {legal('Gizlilik', '/gizlilik')}
      </ActionRow>
    </Screen>
  )
}
