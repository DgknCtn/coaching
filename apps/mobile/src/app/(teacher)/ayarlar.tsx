import { useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { saveOwnContact } from '@iz/shared/services/teacher-contact'
import { svc, supabase, useSettings, useSettingsOp } from '@/teacher/settings-queries'
import { useTeacher } from '@/teacher/use-teacher'
import { CalendarCard } from '@/teacher/calendar-card'
import { space } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { Screen } from '@/ui/screen'
import { Switch } from '@/ui/switch'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// AYARLAR — web /teacher/ayarlar ile aynı servis. Çalışma alanı adını yalnız
// sahip değiştirir. Abonelik bilgisi mobilde yok (Apple 3.1.1).
export default function Settings() {
  const t = useTeacher()
  const q = useSettings()
  const [fullName, setFullName] = useState('')
  const [wsName, setWsName] = useState('')
  const [phone, setPhone] = useState('')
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
    setPhone(q.data.parentPhone ?? '')
  }

  const saveAccount = useSettingsOp((ctx, v: { n: string; w: string }) => svc.updateAccount(supabase, ctx, v.n, v.w), 'Bilgileriniz kaydedildi.')
  const notif = useSettingsOp((ctx, on: boolean) => svc.updateEmailNotifications(supabase, ctx, on))
  const saveContact = useSettingsOp((ctx, v: string) => saveOwnContact(supabase, ctx, v), 'Kaydedildi.')
  const password = useSettingsOp((_ctx, v: { c: string; p: string; p2: string }) => svc.changePassword(supabase, v.c, v.p, v.p2), 'Şifreniz değiştirildi.')

  const section = (title: string, children: React.ReactNode) => (
    <Card style={styles.card}>
      <Text style={{ fontWeight: '600' }} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </Card>
  )

  return (
    <Screen>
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
          {q.data.parentPhone !== null
            ? section(
                'Veliler size nasıl ulaşsın?',
                <>
                  <TextField label="WhatsApp numaranız" value={phone} onChangeText={setPhone} keyboardType="phone-pad" textContentType="telephoneNumber" maxLength={20} />
                  <Text variant="small" tone="muted">
                    Yazarsanız yalnız sizin öğrencilerinizin velileri görür. Boş bırakırsanız görmez.
                  </Text>
                  <Button label="Numarayı kaydet" variant="secondary" loading={saveContact.isPending} onPress={() => saveContact.mutate(phone)} />
                </>
              )
            : null}
          {section(
            'Bildirimler',
            <View style={styles.row}>
              <Text style={styles.flex}>E-posta bildirimleri</Text>
              <Switch
                accessibilityLabel="E-posta bildirimleri"
                value={q.data.emailNotifications}
                onValueChange={v => notif.mutate(v)}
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
  card: { padding: space[4], gap: space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  flex: { flex: 1 },
})
