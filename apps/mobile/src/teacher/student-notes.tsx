import { useState } from 'react'
import { Alert, View } from 'react-native'
import { formatDateTr } from '@iz/shared/format'
import { Button } from '@/ui/button'
import { ListGroup } from '@/ui/list-group'
import { ListRow } from '@/ui/list-row'
import { Icon } from '@/ui/icon'
import { Sheet } from '@/ui/sheet'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { useLastShown } from '@/ui/use-last-shown'
import { space } from '@/theme/tokens'
import { useAddNote, useDeleteNote, usePinNote } from './student-queries'

type Note = { id: string; note_text: string; pinned: boolean; created_at: string }

/** Öğretmenin akademik notları: sabitlenen üstte; yazma ve işlemler alt sayfada. */
export function StudentNotes({ studentId, notes }: { studentId: string; notes: Note[] }) {
  const [adding, setAdding] = useState(false)
  const [text, setText] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const add = useAddNote()
  const pin = usePinNote()
  const remove = useDeleteNote()
  const open = useLastShown(notes.find(n => n.id === openId) ?? null)
  const close = () => setOpenId(null)
  return (
    <View style={{ gap: space[3] }}>
      {notes.length ? (
        <ListGroup>
          {[...notes]
            .sort((a, b) => Number(b.pinned) - Number(a.pinned))
            .map(n => (
              <ListRow
                key={n.id}
                title={n.note_text}
                subtitle={formatDateTr(n.created_at) + (n.pinned ? ' · sabitlendi' : '')}
                trailing={n.pinned ? <Icon name={{ ios: 'pin.fill', android: 'keep' }} size={16} color="primary" /> : undefined}
                onPress={() => setOpenId(n.id)}
              />
            ))}
        </ListGroup>
      ) : (
        <Text tone="muted">Henüz not yok.</Text>
      )}
      <Button label="Not ekle" variant="secondary" onPress={() => setAdding(true)} />
      <Text variant="caption" tone="muted">
        Akademik notlar veliye gösterilmez.
      </Text>

      <Sheet visible={adding} onClose={() => setAdding(false)} title="Not ekle">
        <TextField label="Yeni not" value={text} onChangeText={setText} multiline maxLength={2000} placeholder="Görüşmede konuştuklarınız, dikkat edilecekler…" />
        <Button
          label="Notu ekle"
          disabled={!text.trim()}
          loading={add.isPending}
          onPress={() =>
            add.mutate(
              { studentId, text, pinned: false },
              {
                onSuccess: () => {
                  setText('')
                  setAdding(false)
                },
              }
            )
          }
        />
      </Sheet>
      <Sheet visible={!!openId} onClose={close} title="Not">
        {open ? (
          <>
            <Text>{open.note_text}</Text>
            <ListGroup>
              <ListRow
                title={open.pinned ? 'Sabitlemeyi kaldır' : 'Üste sabitle'}
                arrow={null}
                onPress={() => {
                  close()
                  pin.mutate({ id: open.id, pinned: !open.pinned })
                }}
              />
              <ListRow
                title="Notu sil"
                tone="destructive"
                arrow={null}
                onPress={() =>
                  Alert.alert('Not silinsin mi?', 'Bu işlem geri alınamaz.', [
                    { text: 'Vazgeç', style: 'cancel' },
                    {
                      text: 'Sil',
                      style: 'destructive',
                      onPress: () => {
                        close()
                        remove.mutate(open.id)
                      },
                    },
                  ])
                }
              />
            </ListGroup>
          </>
        ) : null}
      </Sheet>
    </View>
  )
}
