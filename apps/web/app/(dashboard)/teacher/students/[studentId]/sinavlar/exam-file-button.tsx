'use client'

import { useTransition } from 'react'
import { toast } from 'sonner'
import { FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { examFileUrlAction } from './actions'

/** Ekli sınav dosyasını süreli bağlantıyla açar (alan özel; 174). */
export function ExamFileButton({ filePath }: { filePath: string }) {
  const [pending, start] = useTransition()
  return (
    <Button
      size="xs"
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await examFileUrlAction(filePath)
          if (r.url) window.open(r.url, '_blank', 'noopener')
          else toast.error(r.error ?? 'Dosya açılamadı.')
        })
      }
    >
      <FileText className="size-3" /> Sınav dosyası
    </Button>
  )
}
