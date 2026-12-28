import { courseLayout, interleaveColumns } from '@iz/shared/academic-tasks'
import { compareHomeworkItems } from '@/lib/homework-status'

// ÖDEV KONTROLÜNÜN SIRASI (Revize 4.1 D4): ders, sonra kitap, kitabın içinde
// konu ve test sırası. Koç bir kitabı açar, bütün testlerine bakar, sonrakine
// geçer. Dersler, öğrencinin Dersler sekmesindeki sırayla gelir.

export interface ReviewCourse {
  rank: number
  name: string
}

export function reviewCourses(
  scopes: { id: string; name: string; levelExam: string | null }[],
  layout: ReadonlyMap<string, { col: number | null; pos: number | null }>
): Map<string, ReviewCourse> {
  const ordered = interleaveColumns(
    courseLayout(scopes.map(s => ({ scopeId: s.id, name: s.name, levelExam: s.levelExam, layoutCol: layout.get(s.id)?.col ?? null, layoutPos: layout.get(s.id)?.pos ?? null })))
  )
  return new Map(ordered.map((c, rank) => [c.scopeId, { rank, name: c.name }]))
}

export interface ReviewItem {
  scopeId: string | null
  subject: string | null
  bookId: string | null
  bookTitle: string | null
  sectionOrderIndex: number | null
  unitOrderIndex: number | null
}

/** Dersi olmayan kitap, kitabın kendi ders adıyla en sonda durur. */
export function reviewCourseName(item: ReviewItem, courses: ReadonlyMap<string, ReviewCourse>): string {
  return (item.scopeId && courses.get(item.scopeId)?.name) || item.subject || 'Diğer'
}

export function compareForReview(courses: ReadonlyMap<string, ReviewCourse>) {
  const rank = (i: ReviewItem) => (i.scopeId ? courses.get(i.scopeId)?.rank : undefined) ?? courses.size
  const text = (a: string, b: string) => a.localeCompare(b, 'tr', { numeric: true })
  return (a: ReviewItem, b: ReviewItem) =>
    rank(a) - rank(b) ||
    text(reviewCourseName(a, courses), reviewCourseName(b, courses)) ||
    text(a.bookTitle ?? '', b.bookTitle ?? '') ||
    text(a.bookId ?? '', b.bookId ?? '') ||
    compareHomeworkItems(a, b)
}
