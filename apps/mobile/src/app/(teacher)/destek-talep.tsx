import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'

import { formatDateTimeTr } from '@iz/shared/format'
import { svc, supabase, useSettingsOp, useTicket } from '@/teacher/settings-queries'
import { radius, space, useTheme } from '@/theme/tokens'
import { BackLink } from '@/ui/back-link'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

export default function Ticket() {
  const { c } = useTheme()
  const { id } = useLocalSearchParams<{ id: string }>()
  const q = useTicket(id)
  const [body, setBody] = useState('')
  const reply = useSettingsOp((_ctx, b: string) => svc.replyTicket(supabase, id!, b))
  const close = useSettingsOp((_ctx, _v: null) => svc.closeTicket(supabase, id!), 'Talep kapatıldı.')
  const closed = q.data?.ticket?.status === 'closed'

  return (
    <Screen>
      <BackLink label="Destek" />
      <Text variant="heading" accessibilityRole="header">
        {q.data?.ticket?.subject ?? 'Talep'}
      </Text>
      {queryFallback(q, { what: 'Talep' })}
      {(q.data?.messages ?? []).map(m => (
        <View key={m.id} style={[styles.msg, { backgroundColor: m.is_staff ? c.muted : c.card, borderColor: c.border, alignSelf: m.is_staff ? 'flex-start' : 'flex-end' }]}>
          <Text variant="caption" tone="muted">
            {m.is_staff ? 'İZ Destek' : (m.author_name ?? 'Siz')} · {formatDateTimeTr(m.created_at)}
          </Text>
          <Text>{m.body}</Text>
        </View>
      ))}
      {!closed ? (
        <>
          <TextField label="Yanıtınız" value={body} onChangeText={setBody} maxLength={5000} multiline />
          <Button label="Gönder" disabled={!body.trim()} loading={reply.isPending} onPress={() => reply.mutate(body, { onSuccess: () => setBody('') })} />
          <Button label="Talebi kapat" variant="ghost" onPress={() => close.mutate(null)} />
        </>
      ) : (
        <Text tone="muted">Bu talep kapandı.</Text>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({ msg: { maxWidth: '88%', borderWidth: 1, borderRadius: radius.lg, padding: space[3], gap: 2 } })
