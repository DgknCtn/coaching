'use client'

import { useState, useTransition } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { MfaForm } from '@/components/shared/mfa-form'
import { createClient } from '@/lib/supabase/client'
import { setMfaAdminSkipAction, setMfaPanelSkipAction } from '../actions'

// İsteğe bağlı iki aşamalı doğrulama (İnceleme raporu §6.1). Açıkken
// middleware her girişte kod ister (/iki-asamali). Kapatma için oturum
// zaten aal2: açık hesaba kodsuz girilemiyor.
//
// "Öğretmen paneline girerken kod sor" (189): doğrulayıcı kalır, yalnız
// öğretmen panelinde kod sorulmaz.
//
// "Yönetim paneline girerken kod sor" (192): yalnız yönetici hesabında
// görünür; ayrı tercih, çünkü yönetim bütün alanların verisini taşır.
export function TwoFactorCard({
  factorId,
  skipPanel = false,
  isAdmin = false,
  skipAdmin = false,
}: {
  factorId: string | null
  skipPanel?: boolean
  isAdmin?: boolean
  skipAdmin?: boolean
}) {
  const router = useRouter()
  const [setup, setSetup] = useState(false)
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  // Kurulumdan sonra açıldığı sayfaya döner (Ayarlar ya da Güvenlik).
  const here = usePathname()
  const [askOnPanel, setAskOnPanel] = useState(!skipPanel)
  const [askOnAdmin, setAskOnAdmin] = useState(!skipAdmin)

  function toggleAdmin(next: boolean) {
    setError(null)
    setAskOnAdmin(next)
    start(async () => {
      const r = await setMfaAdminSkipAction(!next)
      if (r.error) {
        setAskOnAdmin(!next)
        setError(r.error)
        return
      }
      router.refresh()
    })
  }

  function toggleAsk(next: boolean) {
    setError(null)
    setAskOnPanel(next)
    start(async () => {
      const r = await setMfaPanelSkipAction(!next)
      if (r.error) {
        setAskOnPanel(!next)
        setError(r.error)
        return
      }
      router.refresh()
    })
  }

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
        <div className="space-y-3">
          <label className="flex cursor-pointer items-start gap-3 rounded-md border p-3 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-primary"
              checked={askOnPanel}
              disabled={pending}
              onChange={e => toggleAsk(e.target.checked)}
            />
            <span>
              <span className="font-medium">Öğretmen paneline girerken kod sor</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Kapatırsanız doğrulayıcı hesabınızda kalır ama öğretmen paneline girişte kod istenmez.
                {isAdmin ? ' Yönetim paneli için aşağıdaki ayar geçerlidir.' : ''}
              </span>
            </span>
          </label>
        </div>
      ) : null}
      {isAdmin && (factorId || skipAdmin) && (
        <label
          className={
            askOnAdmin
              ? 'flex cursor-pointer items-start gap-3 rounded-md border p-3 text-sm'
              : 'flex cursor-pointer items-start gap-3 rounded-md border border-warning-border bg-warning-subtle/50 p-3 text-sm'
          }
        >
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-primary"
            checked={askOnAdmin}
            disabled={pending}
            onChange={e => toggleAdmin(e.target.checked)}
          />
          <span>
            <span className="font-medium">Yönetim paneline girerken kod sor</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              {askOnAdmin
                ? 'Kapatırsanız yönetim paneli yalnız şifreyle açılır. Yönetim bütün çalışma alanlarının verisini taşıdığı için önerilmez.'
                : 'Kapalı: yönetim paneline şifreyle girilir. Bütün çalışma alanlarının verisi tek şifreye bağlı.'}
            </span>
          </span>
        </label>
      )}
      {factorId ? (
        <Button variant="outline" size="sm" disabled={pending} onClick={disable}>
          {pending && <Loader2 className="animate-spin" />}
          Doğrulayıcıyı kaldır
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
