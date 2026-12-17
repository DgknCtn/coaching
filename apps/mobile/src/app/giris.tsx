import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import { usePreventScreenCapture } from 'expo-screen-capture'
import { router } from 'expo-router'

import { useAuth } from '@/auth/session'
import { api } from '@/lib/api'
import { useOnboardingRole } from '@/lib/onboarding'
import { MIN_TOUCH, space } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'

// GİRİŞ (docs/mobile-plan.md §2.1). Web'in tek giriş formuyla aynı:
// "E-posta veya kullanıcı adı" + "Şifre veya PIN"; doğrulama, hız sınırı
// ve kilit mesajları sunucudaki ortak çekirdekte (lib/auth/login-core.ts).
// Hesap oluşturma YOK (K-02): hesapları öğretmen ya da kurum açar.

export default function Login() {
  // PIN ve şifre ekranının görüntüsü alınamaz (Android FLAG_SECURE; iOS'ta
  // kayıt/ekran paylaşımı sırasında gizlenir).
  usePreventScreenCapture('giris')
  const { signIn } = useAuth()
  const role = useOnboardingRole()
  const [identifier, setIdentifier] = useState('')
  const [secret, setSecret] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [pinReset, setPinReset] = useState<'closed' | 'open' | 'sent'>('closed')

  const isEmail = identifier.includes('@')
  const looksLikeUsername = identifier.trim().length > 0 && !isEmail

  async function submit() {
    setBusy(true)
    setError(null)
    const res = await signIn(identifier, secret)
    setBusy(false)
    if (res.error) {
      setError(res.error)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
    } else {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    }
  }

  async function requestPinReset() {
    setBusy(true)
    setError(null)
    const res = await api('/api/mobile/auth/pin-reset', { body: { username: identifier } })
    setBusy(false)
    if (!res.ok) setError(res.error)
    else setPinReset('sent')
  }

  const heading =
    role === 'teacher' ? 'Öğretmen girişi' : role === 'student' ? 'Öğrenci girişi' : role === 'parent' ? 'Veli girişi' : 'Giriş yap'

  return (
    <Screen>
      <View style={styles.header}>
        <Text variant="display" tone="primary">
          İZ
        </Text>
        <Text variant="heading" accessibilityRole="header">
          {heading}
        </Text>
        <Text tone="muted">
          Öğretmenler e-posta ve şifreyle, öğrenci ve veliler öğretmenin verdiği kullanıcı adı ve PIN ile girer.
        </Text>
      </View>

      <TextField
        label="E-posta veya kullanıcı adı"
        // Maestro: etiket metni ile kutu aynı adı taşıdığı için kutuya kimlikle dokunulur.
        testID="giris-kimlik"
        value={identifier}
        onChangeText={setIdentifier}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        textContentType="username"
        autoComplete="username"
        placeholder="ornek@mail.com ya da ayse.y4821"
        returnKeyType="next"
      />

      {pinReset === 'closed' ? (
        <>
          <TextField
            label="Şifre veya PIN"
            testID="giris-sifre"
            value={secret}
            onChangeText={setSecret}
            secureTextEntry
            // Kullanıcı adı yazıldıysa 6 haneli PIN için sayı klavyesi.
            keyboardType={looksLikeUsername ? 'number-pad' : 'default'}
            maxLength={looksLikeUsername ? 6 : 200}
            textContentType="password"
            autoComplete="current-password"
            error={error}
            returnKeyType="go"
            onSubmitEditing={() => void submit()}
          />
          <Button label="Giriş yap" loading={busy} disabled={!identifier.trim() || !secret} onPress={() => void submit()} />
          <View style={styles.links}>
            <Pressable
              accessibilityRole="link"
              style={styles.link}
              onPress={() => router.push('/sifremi-unuttum')}
            >
              <Text tone="primary">Şifremi unuttum</Text>
            </Pressable>
            <Pressable accessibilityRole="button" style={styles.link} onPress={() => { setError(null); setPinReset('open') }}>
              <Text tone="primary">PIN&apos;imi unuttum</Text>
            </Pressable>
          </View>
        </>
      ) : pinReset === 'open' ? (
        <View style={styles.block}>
          <Text tone="muted">
            Kullanıcı adını yaz; öğretmenine yeni PIN isteği gider. Yeni PIN&apos;i öğretmenin sana iletir.
          </Text>
          {error ? (
            <Text variant="small" tone="destructive" accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          <Button label="PIN isteği gönder" loading={busy} disabled={!looksLikeUsername} onPress={() => void requestPinReset()} />
          <Button label="Vazgeç" variant="ghost" onPress={() => setPinReset('closed')} />
        </View>
      ) : (
        <View style={styles.block}>
          <Text tone="success" accessibilityLiveRegion="polite">
            İsteğin iletildi. Öğretmenin yeni PIN verince sana iletecek.
          </Text>
          <Button label="Girişe dön" variant="secondary" onPress={() => setPinReset('closed')} />
        </View>
      )}

      <Text variant="small" tone="muted" style={styles.note}>
        Hesabınızı öğretmeniniz ya da kurumunuz oluşturur.
      </Text>
    </Screen>
  )
}

const styles = StyleSheet.create({
  header: { gap: space[2], marginTop: space[6], marginBottom: space[2] },
  links: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
  link: { minHeight: MIN_TOUCH, justifyContent: 'center' },
  block: { gap: space[3] },
  note: { textAlign: 'center', marginTop: 'auto' },
})
