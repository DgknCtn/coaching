import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'

import { formatDateTr } from '@iz/shared/format'
import { svc, supabase, useSettingsOp, useTickets } from '@/teacher/settings-queries'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { BackLink } from '@/ui/back-link'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// DESTEK — web /teacher/destek ile aynı servis.
export default function Support() {
  const { c } = useTheme()
  const q = useTickets()
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const open = useSettingsOp((ctx, v: { s: string; b: string }) => svc.openTicket(supabase, ctx, v.s, v.b, 'genel'), 'Talebiniz alındı.')

  return (
    <Screen>
      <BackLink label="Daha" />
      <Text variant="heading" accessibilityRole="header">
        Destek
      </Text>
      {queryFallback(q, { what: 'Destek talepleri' })}
      <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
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
      </View>
      {(q.data ?? []).map(t => (
        <Pressable
          key={t.id}
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/destek-talep', params: { id: t.id } })}
          style={[styles.card, styles.item, { backgroundColor: c.card, borderColor: c.border }]}
        >
          <Text style={{ fontWeight: '600' }}>{t.subject}</Text>
          <Text variant="small" tone="muted">
            {t.status === 'closed' ? 'Kapandı' : 'Açık'} · {formatDateTr(t.last_message_at ?? t.created_at)}
          </Text>
        </Pressable>
      ))}
    </Screen>
  )
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space[3], gap: space[2] },
  item: { minHeight: MIN_TOUCH },
})
