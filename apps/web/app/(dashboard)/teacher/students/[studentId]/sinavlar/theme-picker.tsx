'use client'

import { NativeSelect } from '@/components/ui/native-select'
import { themeLabel, type CurriculumCourse } from '@iz/shared/curriculum-catalog'

// Resmî müfredat teması seçimi (188): önce ders, sonra temalar. Sınav
// ekleme diyaloğu ve sınav kartı ortak kullanır.

export function ThemePicker({
  courses,
  courseId,
  onCourse,
  selected,
  onToggle,
}: {
  courses: CurriculumCourse[]
  courseId: string
  onCourse: (id: string) => void
  selected: ReadonlySet<string>
  onToggle: (themeId: string) => void
}) {
  const course = courses.find(c => c.id === courseId)
  return (
    <div className="space-y-2">
      <NativeSelect aria-label="Resmî ders" value={courseId} onChange={e => onCourse(e.target.value)}>
        <option value="">Resmî müfredat seçilmedi</option>
        {courses.map(c => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </NativeSelect>
      {course && (
        <ul className="divide-y rounded-md border">
          {course.themes.map(t => (
            <li key={t.id}>
              <label className="flex cursor-pointer items-start gap-3 px-3 py-2 text-sm">
                <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={selected.has(t.id)} onChange={() => onToggle(t.id)} />
                <span className="flex-1 leading-5">{themeLabel(t)}</span>
                {t.hours !== null && <span className="text-xs tabular-nums text-muted-foreground">{t.hours} saat</span>}
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Kapsam adından resmî ders tahmini: branş adı ve sınıf numarası geçiyorsa. */
export function guessCourse(courses: CurriculumCourse[], scopeName: string): string {
  const name = scopeName.toLocaleLowerCase('tr')
  const hit = courses.find(c => name.includes(c.subject.toLocaleLowerCase('tr')) && new RegExp(`\\b${c.grade}\\b`).test(name))
  return hit?.id ?? ''
}
