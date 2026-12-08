'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import type { CurriculumCourse } from '@iz/shared/curriculum-catalog'
import { setExamThemesAction } from './actions'
import { ThemePicker, guessCourse } from './theme-picker'

// Var olan sınava resmî müfredat teması atama (188). Tema seçilince sonuç
// tablosu tema → öğrenme çıktısı satırlarıyla okunur.
export function ExamThemesDialog({
  studentId,
  examId,
  scopeName,
  themeIds,
  courses,
  suggestedThemeIds = [],
  scopeCourseId,
  prominent = false,
}: {
  /** Sıradaki adım kutusunda daha büyük düğme. */
  prominent?: boolean
  studentId: string
  examId: string
  scopeName: string
  themeIds: string[]
  courses: CurriculumCourse[]
  /** Teması yoksa: kapsam konularının bağlarından gelen temalar (188). */
  suggestedThemeIds?: string[]
  /** Kapsamın bağlı olduğu resmî ders (188). */
  scopeCourseId?: string
}) {
  const initialThemes = themeIds.length ? themeIds : suggestedThemeIds
  const initialCourse =
    courses.find(c => c.themes.some(t => initialThemes.includes(t.id)))?.id ?? scopeCourseId ?? guessCourse(courses, scopeName)
  const [open, setOpen] = useState(false)
  const [courseId, setCourseId] = useState(initialCourse)
  const [selected, setSelected] = useState<Set<string>>(new Set(initialThemes))
  const [pending, start] = useTransition()

  function save() {
    start(async () => {
      const r = await setExamThemesAction(studentId, examId, [...selected])
      if (r.error) return void toast.error(r.error)
      toast.success('Sınavın temaları kaydedildi.')
      setOpen(false)
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button size={prominent ? 'sm' : 'xs'} variant="outline">
            {themeIds.length ? 'Müfredat temaları' : 'Müfredata bağla'}
          </Button>
        }
      />
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Sınavın resmî müfredat temaları</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Sınavın kapsadığı temaları seçin. Sonuç, kitap sayfalarının resmî eşlemesiyle tema ve öğrenme çıktısı düzeyinde okunur.
          </p>
          <ThemePicker
            courses={courses}
            courseId={courseId}
            onCourse={id => {
              setCourseId(id)
              setSelected(new Set())
            }}
            selected={selected}
            onToggle={id =>
              setSelected(prev => {
                const next = new Set(prev)
                if (next.has(id)) next.delete(id)
                else next.add(id)
                return next
              })
            }
          />
          <div className="flex justify-end border-t pt-4">
            <Button disabled={pending} onClick={save}>
              {pending && <Loader2 className="animate-spin" />}
              Kaydet
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
