import { useEffect, useRef, useState } from 'react'
import { dayDoneText } from '@iz/shared/day-done'
import type { HaftamView } from '@iz/shared/loaders/haftam'
import type { Streak } from '@iz/shared/streak'
import { dayCount, dayItems, isTodayDone } from '@iz/shared/week-day'
import { prefs } from '@/lib/prefs'
import { askForReview, REVIEW_STREAK } from '@/lib/store-review'

// GÜN BİTTİ (docs/mobil-ux-plan.md §6.2): günün son işi öğrencinin bir
// dokunuşuyla bitince, günde bir kez. Açılışta zaten bitmiş gün kutlanmaz.

/** Palamut sayaca konsun, açık sayfa insin; kutlama ondan sonra. */
const SETTLE_MS = 380

interface Input {
  view: HaftamView | null | undefined
  pending: ReadonlySet<string>
  streak: Streak | null
  studentId: string | undefined
  /** Üstte açık bir sayfa var; kutlama o kapanınca çıkar. */
  waiting: boolean
}

export function useDayDone(input: Input) {
  const [text, setText] = useState<{ title: string; message: string } | null>(null)
  const [visible, setVisible] = useState(false)
  const latest = useRef(input)
  // Öğrenci bu oturumda bir iş bitirdi; gün o yüzden bitti sayılır.
  const armed = useRef(false)

  async function check() {
    const { view, pending, streak, studentId } = latest.current
    if (!armed.current || !view || !isTodayDone(view, pending)) return
    armed.current = false
    const key = `${studentId}:${view.today}`
    if ((await prefs.dayDone()) === key) return
    await prefs.setDayDone(key)
    setText(dayDoneText(dayCount(dayItems(view, view.today, pending)).total, streak))
  }

  useEffect(() => {
    latest.current = input
    // Maddeli ve süreli görevde "bitti" sunucudan gelir: her yeni görünümde bakılır.
    if (armed.current) void check()
  })
  const { waiting } = input
  useEffect(() => {
    if (!text || waiting) return
    const t = setTimeout(() => setVisible(true), SETTLE_MS)
    return () => clearTimeout(t)
  }, [text, waiting])

  return {
    visible,
    title: text?.title ?? '',
    message: text?.message,
    /** Bir iş bitti (gönderildi ya da kuyruğa yazıldı). */
    workDone: () => {
      armed.current = true
      void check()
    },
    close: () => {
      setVisible(false)
      setText(null)
      if ((latest.current.streak?.current ?? 0) >= REVIEW_STREAK) void askForReview()
    },
  }
}
