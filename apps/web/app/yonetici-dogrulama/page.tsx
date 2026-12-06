import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { MfaForm } from '@/components/shared/mfa-form'

// YÖNETİCİ İKİ AŞAMALI DOĞRULAMA (İnceleme raporu P0-2, migration 177).
//
// Yönetim yetkisi (is_platform_admin) artık aal2 oturum istiyor. Bu sayfa
// /admin'in DIŞINDA: admin layout'u aal1 oturumu buraya yönlendirir; içeride
// olsaydı döngüye girerdi. Yönetici bayrağı kişinin KENDİ profilinden
// okunur (is_platform_admin() aal1'de false döner).

export const metadata: Metadata = { title: 'Yönetici doğrulaması', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function AdminMfaPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: own } = await supabase.from('profiles').select('is_platform_admin').eq('auth_user_id', user.id).maybeSingle()
  if (!own?.is_platform_admin) redirect('/')

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (aal?.currentLevel === 'aal2') redirect('/admin')

  const { data: factors } = await supabase.auth.mfa.listFactors()
  const verified = (factors?.totp ?? []).find(f => f.status === 'verified')

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-4 py-10">
      <div className="space-y-2">
        <h1 className="text-xl font-semibold tracking-tight">Yönetici doğrulaması</h1>
        <p className="text-sm text-muted-foreground">
          Yönetim paneli bütün çalışma alanlarının verisine eriştiği için şifrenin yanında doğrulayıcı uygulamadan (Google
          Authenticator, 1Password, Authy…) 6 haneli kod istenir.
        </p>
      </div>
      <MfaForm factorId={verified?.id ?? null} redirectTo="/admin" friendlyName="İZ yönetici" />
    </main>
  )
}
