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
}: {
  studentId: string
  examId: string
  scopeName: string
  themeIds: string[]
  courses: CurriculumCourse[]
}) {
  const initialCourse = courses.find(c => c.themes.some(t => themeIds.includes(t.id)))?.id ?? guessCourse(courses, scopeName)
  const [open, setOpen] = useState(false)
  const [courseId, setCourseId] = useState(initialCourse)
  const [selected, setSelected] = useState<Set<string>>(new Set(themeIds))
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
      <DialogTrigger render={<Button size="xs" variant="outline">{themeIds.length ? 'Müfredat temaları' : 'Müfredata bağla'}</Button>} />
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
