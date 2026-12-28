import { toast } from 'sonner'
import { undoLastAction } from '@/app/(dashboard)/teacher/students/[studentId]/undo-actions'

export const UNDO_MS = 10_000

let last: string | number | undefined

/** "5 test ödeve eklendi · Geri al" (10 saniye). Yalnız SON işlem geri
 *  alınabilir: yenisi gelince öncekinin düğmesi kalkar. */
export function showUndo(message: string, undo: () => void, description?: string) {
  if (last !== undefined) toast.dismiss(last)
  last = toast.success(message, { description, duration: UNDO_MS, action: { label: 'Geri al', onClick: undo } })
}

/** Sunucu işleminin bildirimi; geri alınacak kayıt yoksa düz bildirim. */
export function actionToast(message: string, studentId: string, undoId: string | undefined, onUndone?: () => void) {
  if (!undoId) {
    toast.success(message)
    return
  }
  showUndo(message, async () => {
    const r = await undoLastAction(studentId, undoId)
    if (r.error) toast.error(r.error)
    else {
      toast.success('Son işlem geri alındı.')
      onUndone?.()
    }
  })
}
