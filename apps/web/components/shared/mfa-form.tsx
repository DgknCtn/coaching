'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createClient } from '@/lib/supabase/client'

// Supabase MFA (TOTP). Doğrulama başarılı olunca oturum aal2'ye çıkar:
// yöneticide is_platform_admin() true döner (177), doğrulayıcı kurmuş her
// hesapta middleware paneli açar (/iki-asamali). Kayıt yarım kalırsa
// doğrulanmamış eski kayıt temizlenip yeniden başlanır.

type Enroll = { factorId: string; qr: string; secret: string }

export function MfaForm({
  factorId,
  redirectTo,
  friendlyName = 'İZ',
}: {
  factorId: string | null
  /** Doğrulama sonrası gidilecek adres. */
  redirectTo: string
  friendlyName?: string
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [enroll, setEnroll] = useState<Enroll | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const activeFactor = factorId ?? enroll?.factorId ?? null

  function beginEnroll() {
    setError(null)
    start(async () => {
      const supabase = createClient()
      const { data: list } = await supabase.auth.mfa.listFactors()
      for (const f of list?.all ?? []) {
        if (f.factor_type === 'totp' && f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id })
      }
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName })
      if (error || !data) {
        setError('Doğrulayıcı kaydı başlatılamadı. Supabase projesinde TOTP açık olmalı; tekrar deneyin.')
        return
      }
      setEnroll({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret })
    })
  }

  function verify() {
    if (!activeFactor) return
    setError(null)
    start(async () => {
      const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId: activeFactor, code: code.trim() })
      if (error) {
        setError('Kod doğrulanamadı. Uygulamadaki güncel 6 haneli kodu girin.')
        return
      }
      router.replace(redirectTo)
      router.refresh()
    })
  }

  if (!factorId && !enroll) {
    return (
      <div className="space-y-3 rounded-lg border bg-card p-5">
        <p className="text-sm">Bu hesap için henüz doğrulayıcı kurulmamış. Bir kez kurmanız yeterli.</p>
        <Button disabled={pending} onClick={beginEnroll}>
          {pending && <Loader2 className="animate-spin" />}
          Doğrulayıcıyı kur
        </Button>
        {error && <p className="text-sm text-destructive-foreground">{error}</p>}
      </div>
    )
  }

  return (
    <form
      className="space-y-4 rounded-lg border bg-card p-5"
      onSubmit={e => {
        e.preventDefault()
        verify()
      }}
    >
      {enroll && (
        <div className="space-y-3">
          <p className="text-sm">Doğrulayıcı uygulamayla bu kodu tarayın:</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- Supabase'in ürettiği SVG data URL */}
          <img src={enroll.qr} alt="Doğrulayıcı QR kodu" className="size-44 rounded-md border bg-white p-2" />
          <p className="text-xs text-muted-foreground">
            Tarayamıyorsanız anahtarı elle girin: <code className="break-all font-mono">{enroll.secret}</code>
          </p>
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="mfa-code">6 haneli kod</Label>
        <Input
          id="mfa-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
          autoFocus
        />
      </div>
      {error && <p className="text-sm text-destructive-foreground">{error}</p>}
      <Button type="submit" disabled={pending || code.length !== 6}>
        {pending && <Loader2 className="animate-spin" />}
        Doğrula
      </Button>
    </form>
  )
}
