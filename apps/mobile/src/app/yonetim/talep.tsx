import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'

import { formatDateTimeTr } from '@iz/shared/format'
import { useAdminTicketMessages, useAdminTicketOp } from '@/admin/queries'
import { radius, space, useTheme } from '@/theme/tokens'
import { BackLink } from '@/ui/back-link'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// TALEP YAZIŞMASI (P8c) — yönetici yanıtı "İZ Destek" olarak görünür
// (sunucu çağırandan türetir). Öğretmenin destek ekranının aynası.
export default function AdminTicket() {
  const { c } = useTheme()
  const { id, subject, closed } = useLocalSearchParams<{ id: string; subject?: string; closed?: string }>()
  const q = useAdminTicketMessages(id)
  const op = useAdminTicketOp(id)
  const [body, setBody] = useState('')
  const [isClosed, setIsClosed] = useState(closed === '1')

  return (
    <Screen>
      <BackLink label="Talepler" />
      <Text variant="heading" accessibilityRole="header">
        {subject ?? 'Talep'}
      </Text>
      {queryFallback(q, { what: 'Yazışma' })}
      {(q.data ?? []).map((m, i) => (
        <View
          key={`${m.created_at}-${i}`}
          style={[styles.msg, { backgroundColor: m.is_staff ? c.muted : c.card, borderColor: c.border, alignSelf: m.is_staff ? 'flex-end' : 'flex-start' }]}
        >
          <Text variant="caption" tone="muted">
            {m.is_staff ? 'İZ Destek' : (m.author_name ?? 'Kullanıcı')} · {formatDateTimeTr(m.created_at)}
          </Text>
          <Text>{m.body}</Text>
        </View>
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

const styles = StyleSheet.create({ msg: { maxWidth: '88%', borderWidth: 1, borderRadius: radius.lg, padding: space[3], gap: 2 } })
