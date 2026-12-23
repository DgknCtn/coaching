import type { AcademicTask } from './academic-tasks'
import type { HaftamCard } from './haftam'
import { localDateString } from './homework-status'
import type { HaftamView } from './loaders/haftam'

// SEÇİLİ GÜN (docs/mobil-ux-plan.md §6.2). Liste ile haftanın izi aynı işleri
// sayar: o güne konanlar ve günü seçilmeden o gün bitirilenler.

export interface DayWork {
  cards: HaftamCard[]
  tasks: AcademicTask[]
}
export interface DayItems {
  open: DayWork
  done: DayWork
}
type Week = Pick<HaftamView, 'today' | 'days' | 'unplanned' | 'poolTasks'>

const NONE: ReadonlySet<string> = new Set()

/** `pending`: "Bitti" denmiş, internet bekleyen iş kalemleri. */
const isDone = (card: HaftamCard, pending: ReadonlySet<string>) => card.submitted || card.works.every(w => w.submitted || pending.has(w.id))
const isTaskDone = (task: AcademicTask) => task.status === 'done'

export function dayItems(view: Week, date: string, pending: ReadonlySet<string> = NONE): DayItems {
  const day = view.days.find(d => d.date === date)
  const cards = day?.cards ?? []
  const tasks = day?.tasks ?? []
  const finishedThatDay = (on: string | null | undefined) => (on ?? view.today) === date
  return {
    open: { cards: cards.filter(c => !isDone(c, pending)), tasks: tasks.filter(t => !isTaskDone(t)) },
    done: {
      cards: [
        ...cards.filter(c => isDone(c, pending)),
        ...view.unplanned.filter(c => isDone(c, pending) && finishedThatDay(c.works.map(w => w.deliveredOn).find(Boolean))),
      ],
      tasks: [
        ...tasks.filter(isTaskDone),
        ...view.poolTasks.filter(t => isTaskDone(t) && finishedThatDay(t.completedAt && localDateString(new Date(t.completedAt)))),
      ],
    },
  }
}

/** Günü seçilmemiş, bitmemiş işler. */
export function unplannedItems(view: Week, pending: ReadonlySet<string> = NONE): DayWork {
  return { cards: view.unplanned.filter(c => !isDone(c, pending)), tasks: view.poolTasks.filter(t => !isTaskDone(t)) }
}

const works = (w: DayWork) => w.cards.reduce((n, c) => n + c.works.length, 0) + w.tasks.length

/** Çalışma sayısı: kalemler ve görevler. */
export const countWork = works

export function dayCount(items: DayItems): { total: number; done: number } {
  const partly = items.open.cards.reduce((n, c) => n + c.works.filter(w => w.submitted).length, 0)
  return { total: works(items.open) + works(items.done), done: works(items.done) + partly }
}

/**
 * Bugünün işi bitti mi. Bugüne iş konmamışsa gün, haftada açık iş kalmayınca
 * biter: planlama yapmayan öğrenciye ilk işinde "gün bitti" denmez.
 */
export function isTodayDone(view: Week, pending: ReadonlySet<string> = NONE): boolean {
  const items = dayItems(view, view.today, pending)
  if (works(items.done) === 0 || works(items.open) > 0) return false
  const today = view.days.find(d => d.date === view.today)
  if (today && today.cards.length + (today.tasks?.length ?? 0) > 0) return true
  return works(unplannedItems(view, pending)) === 0 && view.days.every(d => works(dayItems(view, d.date, pending).open) === 0)
}

/**
 * İzin altındaki tek cümle: ne kadarı bitti, günde kaç çalışma yeter. Liste
 * ve izle aynı işleri sayar; kalan iş, işi bitmemiş günlere bölünür.
 */
export function weekLine(view: Week, pending: ReadonlySet<string> = NONE): string {
  const items = [...view.days.flatMap(d => d.cards), ...view.unplanned].flatMap(c => c.works)
  const tasks = [...view.days.flatMap(d => d.tasks ?? []), ...view.poolTasks]
  const total = items.length + tasks.length
  const left = items.filter(w => !w.submitted && !pending.has(w.id)).length + tasks.filter(t => !isTaskDone(t)).length
  if (total === 0) return 'Öğretmenin bu haftaya henüz çalışma eklemedi'
  if (left === 0) return total === 1 ? 'Haftanın çalışması bitti' : `Haftanın ${total} çalışması da bitti`
  const days = view.days.map(d => d.date).filter(d => d > view.today || (d === view.today && !isTodayDone(view, pending)))
  const line = `${total - left}/${total} çalışma bitti`
  if (days.length === 0) return line
  return days.at(-1) === view.today ? `${line} · bugün ${left} çalışma kaldı` : `${line} · günde ${Math.ceil(left / days.length)} çalışma yeter`
}
