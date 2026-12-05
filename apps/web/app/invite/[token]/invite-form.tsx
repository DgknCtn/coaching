'use client'

import { useState, useTransition } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2 } from 'lucide-react'
import { acceptInviteAction } from './actions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const schema = z.object({
  fullName: z.string().min(2, 'Ad en az 2 karakter'),
  email: z.string().email('Geçerli e-posta girin'),
  // Yeni şifre en az 10 karakter (İnceleme raporu P0-2).
  password: z.string().min(10, 'Şifre en az 10 karakter'),
})
type FormData = z.infer<typeof schema>

interface Props {
  token: string
  defaultEmail?: string
}

export function InviteForm({ token, defaultEmail }: Props) {
  const [isPending, startTransition] = useTransition()
  const [serverError, setServerError] = useState<string | null>(null)
  // Hesabı olan davetli yanlış şifre girdiğinde çıkışsız kalmasın: sunucu
  // bir sıfırlama yolu döndürüyorsa hatanın altında bağlantı gösterilir.
  const [resetHref, setResetHref] = useState<string | null>(null)

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { email: defaultEmail ?? '' },
  })

  const onSubmit = (data: FormData) => {
    setServerError(null)
    setResetHref(null)
    startTransition(async () => {
      const result = await acceptInviteAction(token, data.fullName, data.email, data.password)
      if (result?.error) {
        setServerError(result.error)
        setResetHref(result.passwordResetHref ?? null)
      }
    })
  }

  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="fullName" className="text-sm font-medium">Ad Soyad</Label>
        <Input id="fullName" placeholder="Ahmet Yılmaz" className="h-11" aria-invalid={!!errors.fullName} aria-describedby={errors.fullName ? 'fullName-error' : undefined} {...register('fullName')} />
        {errors.fullName && <p id="fullName-error" className="text-xs text-destructive">{errors.fullName.message}</p>}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="email" className="text-sm font-medium">E-posta</Label>
        <Input id="email" type="email" autoComplete="email" className="h-11" aria-invalid={!!errors.email} aria-describedby={errors.email ? 'email-error' : undefined} {...register('email')} />
        {errors.email && <p id="email-error" className="text-xs text-destructive">{errors.email.message}</p>}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="password" className="text-sm font-medium">Şifre belirle</Label>
        <Input id="password" type="password" autoComplete="new-password" className="h-11" aria-invalid={!!errors.password} aria-describedby={errors.password ? 'password-error' : undefined} {...register('password')} />
        {errors.password && <p id="password-error" className="text-xs text-destructive">{errors.password.message}</p>}
      </div>
      {serverError && (
        <div className="rounded-lg bg-destructive/8 border border-destructive/20 px-3.5 py-2.5">
          <p className="text-xs text-destructive">{serverError}</p>
          {resetHref && (
            <a
              href={resetHref}
              className="mt-1 inline-block text-xs font-medium text-destructive underline underline-offset-2"
            >
              Şifremi sıfırla
            </a>
          )}
        </div>
      )}
      <Button type="submit" className="w-full h-11 font-medium" disabled={isPending}>
        {isPending && <Loader2 className="size-4 animate-spin" />}
        Hesap Oluştur ve Katıl
      </Button>
    </form>
  )
}
