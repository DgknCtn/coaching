import { useEffect, useState } from 'react'
import { StyleSheet } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { router } from 'expo-router'
import { usePushPermission } from './notifications-screen'
import { space } from '@/theme/tokens'
import { ActionItem, ActionRow } from '@/ui/action-row'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { Text } from '@/ui/text'
import { useTone } from '@/i18n/tone'

// Ana ekranda BİR KEZ gösterilen ön izin kartı. Sistem istemi burada
// açılmaz; kullanıcı Bildirimler ekranında "Bildirimleri aç" der (§6.5).
export const PROMPT_DISMISSED = 'push.promptDismissed.v1'

export function NotificationPrompt({ message }: { message?: string }) {
  const t = useTone()
  const [perm] = usePushPermission()
  const [dismissed, setDismissed] = useState<boolean | null>(null)
  useEffect(() => {
    void AsyncStorage.getItem(PROMPT_DISMISSED).then(v => setDismissed(v === '1'))
  }, [])
  if (perm !== 'undetermined' || dismissed !== false) return null
  const close = () => {
    setDismissed(true)
    void AsyncStorage.setItem(PROMPT_DISMISSED, '1')
  }
  return (
    <Card style={styles.card}>
      <Text style={{ fontWeight: '600' }}>{t('Önemli anları kaçırmayın', 'Önemli anları kaçırma')}</Text>
      <Text variant="small" tone="muted">
        {message ?? t('Ödev ve onaylarla ilgili bildirim almak ister misiniz?', 'Ödevlerinle ilgili bildirim almak ister misin?')}
      </Text>
      <ActionRow>
        <ActionItem>
          <Button label="Şimdi değil" variant="ghost" onPress={close} />
        </ActionItem>
        <ActionItem>
          <Button
            label="Ayarla"
            accessibilityLabel="Bildirimleri ayarla"
            onPress={() => {
              close()
              router.push('/bildirimler' as never)
            }}
          />
        </ActionItem>
      </ActionRow>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { padding: space[4], gap: space[2] },
  row: { flexDirection: 'row', gap: space[2] },
  flex: { flex: 1 },
})
