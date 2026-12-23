import { courseKey } from '@iz/shared/academic-paste'

type Course = { id: string; name: string }

/**
 * Yazıda geçen ders: "coğrafya notları" → TYT Coğrafya. Dersin tam adı
 * geçiyorsa o; birden çok ders uyuyorsa seçim öğrencinin.
 */
export function courseIn(text: string, courses: Course[]): string | null {
  if (courses.length === 1) return courses[0].id
  const key = courseKey(text)
  const only = (found: Course[]) => (found.length === 1 ? found[0].id : null)
  const full = courses.filter(c => key.includes(courseKey(c.name)))
  if (full.length > 0) return only(full)
  return only(
    courses.filter(c => {
      const subject = courseKey(c.name).split(' ').at(-1) ?? ''
      return subject.length > 3 && key.includes(subject)
    })
  )
}
