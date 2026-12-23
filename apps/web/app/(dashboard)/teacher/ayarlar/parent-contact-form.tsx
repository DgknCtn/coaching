'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { saveParentContactAction } from './actions'

/** Veliye açılan WhatsApp numarası (201). Boş bırakmak paylaşımı kapatır. */
export function ParentContactForm({ phone }: { phone: string }) {
  const [value, setValue] = useState(phone)
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  return (
    <form
      className="space-y-2"
      onSubmit={e => {
        e.preventDefault()
        startTransition(async () => {
          const res = await saveParentContactAction(value)
          if (res.error) {
            toast.error(res.error)
            return
          }
          toast.success(value.trim() ? 'Numaranız velilere açıldı.' : 'Numaranız velilere kapatıldı.')
          router.refresh()
        })
      }}
    >
      <Label htmlFor="parent-contact">WhatsApp numaranız</Label>
      <div className="flex flex-wrap gap-2">
        <Input
          id="parent-contact"
          type="tel"
          autoComplete="tel"
          placeholder="05xx xxx xx xx"
          maxLength={20}
          className="max-w-60"
          value={value}
          onChange={e => setValue(e.target.value)}
          aria-describedby="parent-contact-help"
        />
        <Button type="submit" variant="outline" disabled={pending || value.trim() === phone}>
          {pending && <Loader2 className="animate-spin" />}
          Kaydet
        </Button>
      </div>
      <p id="parent-contact-help" className="text-xs text-muted-foreground">
        Yazarsanız yalnız sizin öğrencilerinizin velileri &quot;WhatsApp&apos;tan yaz&quot; düğmesini görür. Boş bırakırsanız görmez.
      </p>
    </form>
  )
}
