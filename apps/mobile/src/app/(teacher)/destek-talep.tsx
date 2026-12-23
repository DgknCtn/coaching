import { useState } from 'react'
import { useLocalSearchParams } from 'expo-router'

import { formatDateTimeTr } from '@iz/shared/format'
import { svc, supabase, useSettingsOp, useTicket } from '@/teacher/settings-queries'
import { Bubble } from '@/ui/bubble'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

export default function Ticket() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const q = useTicket(id)
  const [body, setBody] = useState('')
  const reply = useSettingsOp((_ctx, b: string) => svc.replyTicket(supabase, id!, b))
  const close = useSettingsOp((_ctx, _v: null) => svc.closeTicket(supabase, id!), 'Talep kapatıldı.')
  const closed = q.data?.ticket?.status === 'closed'

  return (
    <Screen>
      <Text variant="heading" accessibilityRole="header">
        {q.data?.ticket?.subject ?? 'Talep'}
      </Text>
      {queryFallback(q, { what: 'Talep' })}
      {(q.data?.messages ?? []).map(m => (
        <Bubble key={m.id} side={m.is_staff ? 'left' : 'right'} muted={m.is_staff}>
          <Text variant="caption" tone="muted">
            {m.is_staff ? 'İZ Destek' : (m.author_name ?? 'Siz')} · {formatDateTimeTr(m.created_at)}
          </Text>
          <Text>{m.body}</Text>
        </Bubble>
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
