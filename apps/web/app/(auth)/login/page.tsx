import Link from 'next/link'
import { AuthShell } from '@/components/shared/auth-shell'
import { choiceHref, packageChoice, PLAN_PATH } from '@/lib/billing/package-choice'
import { UnifiedLoginForm } from '@/components/auth/unified-login-form'
import { PinRequestForm } from '@/components/auth/pin-request-form'
import { studentLoginConfigured } from '@/lib/student-login'
import { TRIAL_DAYS } from '@/lib/plans'

// TEK GİRİŞ EKRANI — koç, öğrenci ve veli.
//
// Önceden koç /login'den, öğrenci ve veli /giris'ten giriyordu; her
// ekranda bir de Google düğmesi vardı. Kullanıcılar kapıları
// karıştırıyordu. Artık tek form: koç e-posta + şifre, öğrenci ve veli
// öğretmenin verdiği kullanıcı adı + PIN. /giris buraya yönlendirir.

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const choice = packageChoice(await searchParams)
  const pinEnabled = studentLoginConfigured()

  return (
    <AuthShell
      title="Giriş"
      description={
        pinEnabled
          ? 'Koçlar e-posta ve şifreyle, öğrenci ve veliler öğretmenin verdiği kullanıcı adı ve PIN ile girer.'
          : 'E-posta adresiniz ve şifrenizle girin.'
      }
      footer={
        <div className="space-y-2 text-center text-sm text-muted-foreground">
          <p>
            Koç musunuz, hesabınız yok mu?{' '}
            <Link
              href="/register"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              {TRIAL_DAYS} gün ücretsiz deneyin
            </Link>
          </p>
          <p className="text-xs">
            Öğrenci ve veliler hesap açmaz; kullanıcı adını öğretmeninden alır.
          </p>
        </div>
      }
    >
      <UnifiedLoginForm next={choice ? choiceHref(PLAN_PATH, choice) : undefined} />

      {pinEnabled && (
        <div className="mt-5 text-center">
          <PinRequestForm />
        </div>
      )}

      <p className="mt-6 rounded-lg bg-muted/50 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
        Daha önce Google ile giriyorsanız: e-posta adresinizle{' '}
        <Link href="/forgot-password" className="font-medium underline-offset-4 hover:underline">
          şifre belirleyin
        </Link>
        , sonra buradan girin.
      </p>
    </AuthShell>
  )
}
