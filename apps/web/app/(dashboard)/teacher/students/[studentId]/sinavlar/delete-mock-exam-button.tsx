'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { deleteMockExamAction } from './actions'

// İki adımlı silme: tarayıcı onay penceresi yerine düğmenin kendisi
// "Emin misiniz?" olur; 4 saniye içinde ikinci tıklama yoksa geri döner.
export function DeleteMockExamButton({ studentId, examId, name }: { studentId: string; examId: string; name: string }) {
  const [armed, setArmed] = useState(false)
  const [pending, start] = useTransition()

  function click() {
    if (!armed) {
      setArmed(true)
      setTimeout(() => setArmed(false), 4000)
      return
    }
    start(async () => {
      const r = await deleteMockExamAction(studentId, examId)
      if (r.error) return void toast.error(r.error)
      toast.success(`${name} silindi.`)
    })
  }

  return (
    <Button size="xs" variant={armed ? 'destructive' : 'ghost'} disabled={pending} onClick={click} aria-label={`${name} denemesini sil`}>
      <Trash2 />
      {armed ? 'Emin misiniz?' : null}
    </Button>
  )
}
