import { useEffect, useRef, useState } from 'react'
import { Keyboard, Pressable, StyleSheet, View, type ScrollViewInstance } from 'react-native'
import * as Haptics from 'expo-haptics'
import { usePreventScreenCapture } from 'expo-screen-capture'
import { router } from 'expo-router'

import { useAuth } from '@/auth/session'
import { api } from '@/lib/api'
import { useOnboardingRole } from '@/lib/onboarding'
import { useSignupOpen } from '@/lib/remote-config'
import { MIN_TOUCH, space } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Chips } from '@/ui/chips'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'

// GİRİŞ (docs/mobile-plan.md §2.1). TEK GİRİŞ SİSTEMİ: öğrencinin ve
// velinin hesabını öğretmen açar (kullanıcı adı + 6 haneli PIN); öğretmen
// e-posta ve şifreyle girer. İki yol aynı formda karışmasın diye ekran
// "Öğrenci / Veli" ve "Öğretmen" diye ayrılır; varsayılan tanıtımda
// seçilen rol. Doğrulama, hız sınırı ve kilit mesajları sunucudaki ortak
// çekirdekte (lib/auth/login-core.ts). Hesap açma yalnız sunucu
// izin verirse (config.signup) ve yalnız öğretmene.
// Davetle e-postayla açılmış eski öğrenci/veli hesapları e-posta
// yolundan girmeye devam eder (öğretmen isterse PIN'e çevirir).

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
  const [mode, setMode] = useState<'member' | 'teacher'>(role === 'teacher' ? 'teacher' : 'member')
  const member = mode === 'member'
  const signupOpen = useSignupOpen()
  const looksLikeUsername = identifier.trim().length > 0 && !identifier.includes('@')
  // Klavye açılınca alanlar en üste gelir: "Giriş yap" klavyenin altında
  // kalıyordu.
  const scroll = useRef<ScrollViewInstance>(null)
  const fieldsY = useRef(0)
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => scroll.current?.scrollTo({ y: fieldsY.current - space[3] }))
    return () => sub.remove()
  }, [])

  function switchMode(m: 'member' | 'teacher') {
    setMode(m)
    setIdentifier('')
    setSecret('')
    setError(null)
    setPinReset('closed')
  }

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

  return (
    <Screen scrollRef={scroll}>
      <View style={styles.header}>
        <Text variant="hero" tone="primary">
          İZ
        </Text>
        <Text variant="heading" accessibilityRole="header">
          İZ&apos;e giriş
        </Text>
      </View>

      <Chips
        label="Kim giriş yapıyor?"
        options={[
          { value: 'member', label: 'Öğrenci / Veli' },
          { value: 'teacher', label: 'Öğretmen' },
        ]}
        value={mode}
        onChange={v => v && switchMode(v)}
      />
      <Text tone="muted">
        {member
          ? 'Öğretmeninin verdiği kullanıcı adı ve 6 haneli PIN ile gir.'
          : 'İZ hesabınızın e-posta ve şifresiyle girin.'}
      </Text>

      <View onLayout={e => { fieldsY.current = e.nativeEvent.layout.y }}>
        <TextField
          label={member ? 'Kullanıcı adı' : 'E-posta'}
          // Maestro: kutuya kimlikle dokunulur (iki modda aynı kimlik).
          testID="giris-kimlik"
          value={identifier}
          onChangeText={setIdentifier}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType={member ? 'default' : 'email-address'}
          textContentType="username"
          autoComplete="username"
          placeholder={member ? 'ör. ayse.y4821' : 'ornek@mail.com'}
          returnKeyType="next"
        />
      </View>

      {pinReset === 'closed' ? (
        <>
          <TextField
            label={member ? 'PIN' : 'Şifre'}
            testID="giris-sifre"
            value={secret}
            onChangeText={setSecret}
            secureTextEntry
            keyboardType={member ? 'number-pad' : 'default'}
            maxLength={member ? 6 : 200}
            textContentType="password"
            autoComplete="current-password"
            error={error}
            returnKeyType="go"
            onSubmitEditing={() => void submit()}
          />
          <Button label="Giriş yap" loading={busy} disabled={!identifier.trim() || !secret} onPress={() => void submit()} />
          <View style={styles.links}>
            {member ? (
              <Pressable accessibilityRole="button" style={styles.link} onPress={() => { setError(null); setPinReset('open') }}>
                <Text tone="primary">PIN&apos;imi unuttum</Text>
              </Pressable>
            ) : (
              <Pressable accessibilityRole="link" style={styles.link} onPress={() => router.push('/sifremi-unuttum')}>
                <Text tone="primary">Şifremi unuttum</Text>
              </Pressable>
            )}
          </View>
          {!member && signupOpen ? <Button label="Hesabınız yok mu? Hesap açın" variant="ghost" onPress={() => router.push('/kayit')} /> : null}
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
        {member
          ? 'Hesabını öğretmenin oluşturur. E-postayla açılmış eski bir hesabın varsa "Öğretmen" sekmesinden e-postanla gir.'
          : 'Öğrenci ve veli hesaplarını öğretmen uygulamadan oluşturur.'}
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
