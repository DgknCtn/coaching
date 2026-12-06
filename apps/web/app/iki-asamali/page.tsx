import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { MfaForm } from '@/components/shared/mfa-form'
import { SignOutLink } from '@/app/erisim/sign-out-link'
import { safeNextPath } from '@/lib/safe-next'

// İKİ AŞAMALI DOĞRULAMA — doğrulayıcı kurmuş hesabın girişi (İnceleme
// raporu §6.1). Middleware, doğrulayıcısı olan ama oturumu aal1'de kalan
// her isteği buraya yollar. Yönetici sayfası (/yonetici-dogrulama) ayrı:
// orada kurulum da zorunlu.

export const metadata: Metadata = { title: 'İki aşamalı doğrulama', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function TwoFactorPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const next = safeNextPath((await searchParams).next)
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (aal?.currentLevel === 'aal2' || aal?.nextLevel !== 'aal2') redirect(next)

  const { data: factors } = await supabase.auth.mfa.listFactors()
  const verified = (factors?.totp ?? []).find(f => f.status === 'verified')
  if (!verified) redirect(next)

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-4 py-10">
      <div className="space-y-2">
        <h1 className="text-xl font-semibold tracking-tight">İki aşamalı doğrulama</h1>
        <p className="text-sm text-muted-foreground">
          Hesabınızda doğrulayıcı açık. Doğrulayıcı uygulamadaki 6 haneli kodu girin.
        </p>
      </div>
      <MfaForm factorId={verified.id} redirectTo={next} />
      {/* Doğrulayıcıya erişemeyen kullanıcı için çıkış yolu; oturum
          kapanmazsa middleware /login'den buraya geri gönderirdi. */}
      <SignOutLink />
    </main>
  )
}
