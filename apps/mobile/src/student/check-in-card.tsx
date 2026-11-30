import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { useSubmitCheckIn } from './homework-queries'

// Durum bildirimi — web'deki kartla aynı seçenekler ve metinler.
const MOODS = [
  { value: 'iyi', label: 'İyi gidiyor' },
  { value: 'idare_eder', label: 'İdare eder' },
  { value: 'zorlaniyorum', label: 'Zorlanıyorum' },
] as const

export function CheckInCard({ checkInId }: { checkInId: string }) {
  const { c } = useTheme()
  const [mood, setMood] = useState<string>('iyi')
  const [message, setMessage] = useState('')
  const send = useSubmitCheckIn()
  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={{ fontWeight: '600' }}>Durum bildirimi</Text>
      <Text variant="small" tone="muted">
        Öğretmenin nasıl gittiğini merak ediyor. Kısaca anlat.
      </Text>
      <View style={styles.moods} accessibilityRole="radiogroup">
        {MOODS.map(m => {
          const on = mood === m.value
          return (
            <Pressable
              key={m.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => setMood(m.value)}
              style={[styles.mood, { borderColor: on ? c.primary : c.border, backgroundColor: on ? c.muted : 'transparent' }]}
            >
              <Text variant="small" style={on ? { color: c.primary, fontWeight: '600' } : undefined}>
                {m.label}
              </Text>
            </Pressable>
          )
        })}
      </View>
      <TextField
        label="Mesaj (isteğe bağlı)"
        placeholder="Eklemek istediğin bir şey var mı? (isteğe bağlı)"
        value={message}
        onChangeText={setMessage}
        maxLength={500}
        multiline
      />
      <Button label="Gönder" loading={send.isPending} onPress={() => send.mutate({ id: checkInId, mood, message })} />
    </View>
  )
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[3] },
  moods: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  mood: { minHeight: MIN_TOUCH, justifyContent: 'center', borderWidth: 1, borderRadius: 999, paddingHorizontal: space[4] },
})
