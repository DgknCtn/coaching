import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { router } from 'expo-router'
import { usePushPermission } from './notifications-screen'
import { radius, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Text } from '@/ui/text'
import { useTone } from '@/i18n/tone'

// Ana ekranda BİR KEZ gösterilen ön izin kartı. Sistem istemi burada
// açılmaz; kullanıcı Bildirimler ekranında "Bildirimleri aç" der (§6.5).
const DISMISSED = 'push.promptDismissed.v1'

export function NotificationPrompt({ message }: { message?: string }) {
  const { c } = useTheme()
  const t = useTone()
  const [perm] = usePushPermission()
  const [dismissed, setDismissed] = useState<boolean | null>(null)
  useEffect(() => {
    void AsyncStorage.getItem(DISMISSED).then(v => setDismissed(v === '1'))
  }, [])
  if (perm !== 'undetermined' || dismissed !== false) return null
  const close = () => {
    setDismissed(true)
    void AsyncStorage.setItem(DISMISSED, '1')
  }
  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={{ fontWeight: '600' }}>{t('Önemli anları kaçırmayın', 'Önemli anları kaçırma')}</Text>
      <Text variant="small" tone="muted">
        {message ?? t('Ödev ve onaylarla ilgili bildirim almak ister misiniz?', 'Ödevlerinle ilgili bildirim almak ister misin?')}
      </Text>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button label="Şimdi değil" variant="ghost" onPress={close} />
        </View>
        <View style={styles.flex}>
          <Button
            label="Bildirimleri ayarla"
            onPress={() => {
              close()
              router.push('/bildirimler' as never)
            }}
          />
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[2] },
  row: { flexDirection: 'row', gap: space[2] },
  flex: { flex: 1 },
})
