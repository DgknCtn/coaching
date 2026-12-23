import { StyleSheet, View } from 'react-native'
import type { HaftamDay } from '@iz/shared/haftam'
import { space } from '@/theme/tokens'
import { IconButton } from '@/ui/icon-button'
import { ListGroup } from '@/ui/list-group'
import { ListRow } from '@/ui/list-row'
import { Text } from '@/ui/text'
import { CheckCircle } from '@/ui/work-card'
import { useDeletePersonal, useTogglePersonal } from './haftam-queries'

/** Günün kişisel maddeleri ve notu; ikisi de yoksa hiçbir şey çizilmez ("+" ile eklenir). */
export function DayExtras({ day, onEditNote }: { day: HaftamDay; onEditNote: () => void }) {
  const toggle = useTogglePersonal()
  const remove = useDeletePersonal()
  return (
    <>
      {day.personalItems.length > 0 ? (
        <ListGroup title="Kendine notların · yalnız sen görürsün">
          {day.personalItems.map(item => (
            <View key={item.id} style={styles.item}>
              <Text style={[styles.flex, item.done && styles.crossed]}>{item.title}</Text>
              <IconButton icon={{ ios: 'trash', android: 'delete' }} label={`${item.title}: sil`} color="mutedForeground" size={18} onPress={() => remove.mutate(item.id)} />
              <CheckCircle done={item.done} label={item.title} onToggle={done => toggle.mutate({ id: item.id, done })} />
            </View>
          ))}
        </ListGroup>
      ) : null}
      {day.dayNote ? (
        <ListGroup title="Günün notu · öğretmenin de görür">
          <ListRow title={day.dayNote} accessibilityHint="Notu düzenle" onPress={onEditNote} />
        </ListGroup>
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', paddingLeft: space[4], paddingRight: space[2], paddingVertical: space[1] },
  flex: { flex: 1 },
  crossed: { textDecorationLine: 'line-through' },
})
