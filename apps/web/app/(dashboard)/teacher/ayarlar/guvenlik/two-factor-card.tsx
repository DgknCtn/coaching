'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { MfaForm } from '@/components/shared/mfa-form'
import { createClient } from '@/lib/supabase/client'

// İsteğe bağlı iki aşamalı doğrulama (İnceleme raporu §6.1). Açıkken
// middleware her girişte kod ister (/iki-asamali). Kapatma için oturum
// zaten aal2: açık hesaba kodsuz girilemiyor.
export function TwoFactorCard({ factorId }: { factorId: string | null }) {
  const router = useRouter()
  const [setup, setSetup] = useState(false)
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const here = '/teacher/ayarlar/guvenlik'

  function disable() {
    if (!factorId) return
    setError(null)
    start(async () => {
      const { error } = await createClient().auth.mfa.unenroll({ factorId })
      if (error) {
        setError('Kapatılamadı. Sayfayı yenileyip tekrar deneyin.')
        return
      }
      router.refresh()
    })
  }

  return (
    <div className="space-y-3 rounded-lg border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium">İki aşamalı doğrulama</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Şifrenin yanında doğrulayıcı uygulamadan (Google Authenticator, 1Password, Authy…) 6 haneli kod istenir.
            Öğrenci ve veli verisi taşıyan hesabınız için önerilir.
          </p>
        </div>
        {factorId ? <Badge variant="success">Açık</Badge> : <Badge variant="neutral">Kapalı</Badge>}
      </div>
      {factorId ? (
        <Button variant="outline" size="sm" disabled={pending} onClick={disable}>
          {pending && <Loader2 className="animate-spin" />}
          Kapat
        </Button>
      ) : setup ? (
        <MfaForm factorId={null} redirectTo={here} />
      ) : (
        <Button size="sm" onClick={() => setSetup(true)}>
          Aç
        </Button>
      )}
      {error && <p className="text-sm text-destructive-foreground">{error}</p>}
    </div>
  )
}
