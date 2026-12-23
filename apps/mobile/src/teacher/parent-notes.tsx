import { useState } from 'react'
import { Alert, View } from 'react-native'
import { formatDateTr } from '@iz/shared/format'
import { space } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { ListGroup } from '@/ui/list-group'
import { ListRow } from '@/ui/list-row'
import { Sheet } from '@/ui/sheet'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { useAddParentNote, useDeleteParentNote, useStudentParentNotes } from './student-queries'

/**
 * Veliye açık notlar (K-U5). Özel nottan bilerek ayrı durur: ayrı düğme, ayrı
 * sayfa, ayrı tablo. Yanlış dokunuş özel notu veliye açamaz.
 */
export function ParentNotes({ studentId }: { studentId: string }) {
  const notes = useStudentParentNotes(studentId).data
  const add = useAddParentNote()
  const remove = useDeleteParentNote()
  const [writing, setWriting] = useState(false)
  const [text, setText] = useState('')
  if (!notes) return null
  return (
    <View style={{ gap: space[3] }}>
      <Text variant="title" accessibilityRole="header">
        Veliye açık notlar
      </Text>
      {notes.length ? (
        <ListGroup>
          {notes.map(n => (
            <ListRow
              key={n.id}
              title={n.note_text}
              subtitle={formatDateTr(n.created_at)}
              arrow={null}
              onPress={() =>
                Alert.alert('Veliye açık not', n.note_text, [
                  { text: 'Kapat', style: 'cancel' },
                  { text: 'Notu sil', style: 'destructive', onPress: () => remove.mutate(n.id) },
                ])
              }
            />
          ))}
        </ListGroup>
      ) : (
        <Text tone="muted">Velinin göreceği not yok.</Text>
      )}
      <Button label="Veliye not yaz" variant="secondary" onPress={() => setWriting(true)} />
      <Sheet visible={writing} onClose={() => setWriting(false)} title="Veliye not yaz">
        <TextField label="Veliye not" value={text} onChangeText={setText} multiline maxLength={1000} placeholder="ör. Bu hafta düzenli çalıştı, tebrikler." />
        <Text variant="small" tone="muted">
          Bu notu öğrencinin velisi kendi özetinde görür.
        </Text>
        <Button
          label="Veliye gönder"
          disabled={!text.trim()}
          loading={add.isPending}
          onPress={() =>
            add.mutate(
              { studentId, text: text.trim() },
              {
                onSuccess: () => {
                  setText('')
                  setWriting(false)
                },
              }
            )
          }
        />
      </Sheet>
    </View>
  )
}
