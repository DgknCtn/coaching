import { useState } from 'react'
import { useLocalSearchParams } from 'expo-router'

import { formatDateTimeTr } from '@iz/shared/format'
import { useAdminTicketMessages, useAdminTicketOp } from '@/admin/queries'
import { Bubble } from '@/ui/bubble'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// TALEP YAZIŞMASI (P8c) — yönetici yanıtı "İZ Destek" olarak görünür
// (sunucu çağırandan türetir). Öğretmenin destek ekranının aynası.
export default function AdminTicket() {
  const { id, subject, closed } = useLocalSearchParams<{ id: string; subject?: string; closed?: string }>()
  const q = useAdminTicketMessages(id)
  const op = useAdminTicketOp(id)
  const [body, setBody] = useState('')
  const [isClosed, setIsClosed] = useState(closed === '1')

  return (
    <Screen>
      <Text variant="heading" accessibilityRole="header">
        {subject ?? 'Talep'}
      </Text>
      {queryFallback(q, { what: 'Yazışma' })}
      {(q.data ?? []).map((m, i) => (
        <Bubble
          key={`${m.created_at}-${i}`}
          side={m.is_staff ? 'right' : 'left'}
          muted={m.is_staff}
        >
          <Text variant="caption" tone="muted">
            {m.is_staff ? 'İZ Destek' : (m.author_name ?? 'Kullanıcı')} · {formatDateTimeTr(m.created_at)}
          </Text>
          <Text>{m.body}</Text>
        </Bubble>
      ))}
      {!isClosed ? (
        <>
          <TextField label="Yanıt" value={body} onChangeText={setBody} maxLength={5000} multiline />
          <Button label="Yanıtla" disabled={!body.trim()} loading={op.isPending} onPress={() => op.mutate({ kind: 'reply', body }, { onSuccess: () => setBody('') })} />
          <Button label="Talebi kapat" variant="ghost" onPress={() => op.mutate({ kind: 'close' }, { onSuccess: () => setIsClosed(true) })} />
        </>
      ) : (
        <Text tone="muted">Bu talep kapandı.</Text>
      )}
    </Screen>
  )
}
