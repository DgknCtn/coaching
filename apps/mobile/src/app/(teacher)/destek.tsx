import { useState } from 'react'
import { StyleSheet } from 'react-native'
import { router } from 'expo-router'

import { formatDateTr } from '@iz/shared/format'
import { svc, supabase, useSettingsOp, useTickets } from '@/teacher/settings-queries'
import { MIN_TOUCH, space } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// DESTEK — web /teacher/destek ile aynı servis.
export default function Support() {
  const q = useTickets()
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const open = useSettingsOp((ctx, v: { s: string; b: string }) => svc.openTicket(supabase, ctx, v.s, v.b, 'genel'), 'Talebiniz alındı.')

  return (
    <Screen>
      {queryFallback(q, { what: 'Destek talepleri' })}
      <Card style={styles.card}>
        <Text style={{ fontWeight: '600' }}>Yeni talep</Text>
        <TextField label="Konu" value={subject} onChangeText={setSubject} maxLength={200} />
        <TextField label="Mesaj" value={body} onChangeText={setBody} maxLength={5000} multiline />
        <Button
          label="Gönder"
          disabled={subject.trim().length < 3 || !body.trim()}
          loading={open.isPending}
          onPress={() =>
            open.mutate(
              { s: subject, b: body },
              {
                onSuccess: r => {
                  setSubject('')
                  setBody('')
                  if ('ticketId' in r && r.ticketId) router.push({ pathname: '/destek-talep', params: { id: r.ticketId } })
                },
              }
            )
          }
        />
      </Card>
      {(q.data ?? []).map(t => (
        <Card
          key={t.id}
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/destek-talep', params: { id: t.id } })}
          style={[styles.card, styles.item]}
        >
          <Text style={{ fontWeight: '600' }}>{t.subject}</Text>
          <Text variant="small" tone="muted">
            {t.status === 'closed' ? 'Kapandı' : 'Açık'} · {formatDateTr(t.last_message_at ?? t.created_at)}
          </Text>
        </Card>
      ))}
    </Screen>
  )
}

const styles = StyleSheet.create({
  card: { padding: space[3], gap: space[2] },
  item: { minHeight: MIN_TOUCH },
})
