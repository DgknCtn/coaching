import { useEffect, useState } from 'react'
import type { AcademicTask } from '@iz/shared/academic-tasks'
import type { HaftamCard, HaftamDay } from '@iz/shared/haftam'
import { Chips } from '@/ui/chips'
import { Icon } from '@/ui/icon'
import { ListGroup } from '@/ui/list-group'
import { ListRow } from '@/ui/list-row'
import { Sheet } from '@/ui/sheet'
import { useMoveCard, useMoveTask } from './haftam-queries'
import { dayOptions } from './week-days'
import { taskDetail, workDetail } from './week-work'

// PLANLANMAMIŞ ÇALIŞMALAR (docs/mobil-ux-plan.md §6.2): önce gün seçilir,
// sonra işlere dokunulur; her iş için ayrı gün seçtirilmez.

type Props = { cards: HaftamCard[]; tasks: AcademicTask[]; days: HaftamDay[]; today: string; onClose: () => void }

export function PlaceSheet({ visible, ...props }: Props & { visible: boolean }) {
  return (
    <Sheet visible={visible} onClose={props.onClose} title="Güne yerleştir">
      <PlaceForm {...props} />
    </Sheet>
  )
}

function PlaceForm({ cards, tasks, days, today, onClose }: Props) {
  const move = useMoveCard()
  const moveTask = useMoveTask()
  const options = dayOptions(days, today)
  const [date, setDate] = useState(options[0]?.value ?? null)
  const left = cards.length + tasks.length
  useEffect(() => {
    if (left === 0) onClose()
  }, [left, onClose])

  const chosen = options.find(o => o.value === date)
  const target = date === today ? 'bugüne ekle' : `${chosen?.spoken} gününe ekle`
  const add = <Icon name={{ ios: 'plus.circle.fill', android: 'add_circle' }} size={26} color="primary" />
  if (!date) return null
  return (
    <>
      <Chips label="Hangi güne?" options={options} value={date} onChange={v => v && setDate(v)} />
      <ListGroup title="Dokununca o güne girer">
        {cards.map(card => (
          <ListRow
            key={card.key}
            title={card.bookTitle}
            subtitle={[card.subject, workDetail(card)].filter(Boolean).join(' · ')}
            accessibilityLabel={`${card.bookTitle}, ${workDetail(card)}, ${target}`}
            arrow={null}
            trailing={add}
            onPress={() => move.mutate({ ids: card.works.map(w => w.id), date })}
          />
        ))}
        {tasks.map(task => (
          <ListRow
            key={task.id}
            title={task.title}
            subtitle={[task.scopeName, taskDetail(task)].filter(Boolean).join(' · ')}
            accessibilityLabel={`${task.title}, ${target}`}
            arrow={null}
            trailing={add}
            onPress={() => moveTask.mutate({ id: task.id, date })}
          />
        ))}
      </ListGroup>
    </>
  )
}
