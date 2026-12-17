import { useState } from 'react'
import { StyleSheet, Switch, View } from 'react-native'

import { svc, supabase, useSettings, useSettingsOp } from '@/teacher/settings-queries'
import { useTeacher } from '@/teacher/use-teacher'
import { CalendarCard } from '@/teacher/calendar-card'
import { radius, space, useTheme } from '@/theme/tokens'
import { BackLink } from '@/ui/back-link'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// AYARLAR — web /teacher/ayarlar ile aynı servis. Çalışma alanı adını yalnız
// sahip değiştirir. Abonelik bilgisi mobilde yok (Apple 3.1.1).
export default function Settings() {
  const { c } = useTheme()
  const t = useTeacher()
  const q = useSettings()
  const [fullName, setFullName] = useState('')
  const [wsName, setWsName] = useState('')
  const [current, setCurrent] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  // Sunucudan gelen değerle formu doldur (veri değişince bir kez). Effect yerine
  // çizim sırasında: ek bir çizim turu ve titreme olmaz.
  const [filledFrom, setFilledFrom] = useState<typeof q.data>(undefined)
  if (q.data && q.data !== filledFrom) {
    setFilledFrom(q.data)
    setFullName(q.data.fullName)
    setWsName(q.data.workspaceName)
  }

  const saveAccount = useSettingsOp((ctx, v: { n: string; w: string }) => svc.updateAccount(supabase, ctx, v.n, v.w), 'Bilgileriniz kaydedildi.')
  const notif = useSettingsOp((ctx, on: boolean) => svc.updateEmailNotifications(supabase, ctx, on))
  const password = useSettingsOp((_ctx, v: { c: string; p: string; p2: string }) => svc.changePassword(supabase, v.c, v.p, v.p2), 'Şifreniz değiştirildi.')

  const section = (title: string, children: React.ReactNode) => (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={{ fontWeight: '600' }} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  )

  return (
    <Screen>
      <BackLink label="Daha" />
      <Text variant="heading" accessibilityRole="header">
        Ayarlar
      </Text>
      {queryFallback(q, { what: 'Ayarlar' })}
      {!q.data ? (
        <Text tone="muted">Yükleniyor…</Text>
      ) : (
        <>
          {section(
            'Hesap',
            <>
              <Text variant="small" tone="muted">{q.data.email}</Text>
              <TextField label="Adınız soyadınız" value={fullName} onChangeText={setFullName} maxLength={120} />
              {t?.role === 'owner' ? <TextField label="Çalışma alanı adı" value={wsName} onChangeText={setWsName} maxLength={120} /> : null}
              <Button label="Kaydet" loading={saveAccount.isPending} onPress={() => saveAccount.mutate({ n: fullName, w: wsName })} />
            </>
          )}
          {section(
            'Bildirimler',
            <View style={styles.row}>
              <Text style={styles.flex}>E-posta bildirimleri</Text>
              <Switch
                accessibilityLabel="E-posta bildirimleri"
                value={q.data.emailNotifications}
                onValueChange={v => notif.mutate(v)}
                trackColor={{ true: c.primary }}
              />
            </View>
          )}
          <CalendarCard />
          {section(
            'Şifre',
            <>
              <TextField label="Mevcut şifre" value={current} onChangeText={setCurrent} secureTextEntry textContentType="password" />
              <TextField label="Yeni şifre" value={pw} onChangeText={setPw} secureTextEntry textContentType="newPassword" />
              <TextField label="Yeni şifre (tekrar)" value={pw2} onChangeText={setPw2} secureTextEntry textContentType="newPassword" />
              <Button
                label="Şifreyi değiştir"
                variant="secondary"
                disabled={!current || !pw || !pw2}
                loading={password.isPending}
                onPress={() =>
                  password.mutate(
                    { c: current, p: pw, p2: pw2 },
                    {
                      onSuccess: () => {
                        setCurrent('')
                        setPw('')
                        setPw2('')
                      },
                    }
                  )
                }
              />
            </>
          )}
        </>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  flex: { flex: 1 },
})
