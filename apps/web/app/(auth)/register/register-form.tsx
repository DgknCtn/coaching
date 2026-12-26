'use client'

import { useEffect, useTransition, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { registerAction } from '../actions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AuthShell } from '@/components/shared/auth-shell'
import { Check, ShieldCheck, Sparkles } from 'lucide-react'
import { TRIAL_CTA_LABEL, TRIAL_DAYS } from '@/lib/plans'
import { registerSchema } from '@/lib/validation'
import { track } from '@/lib/marketing/track'
import { choiceHref, type PackageChoice } from '@/lib/billing/package-choice'

// ŞEMA SUNUCUYLA ORTAK. Burada ayrı bir kopya vardı ve mesajları
// sunucudakinden ayrışmıştı ("Ad en az 2 karakter olmalı" vs "Ad Soyad
// en az 2 karakter olmalı."): aynı formu iki kez doğrulayan iki farklı
// kural. Alan `workspaceName` şemada KALIYOR — form artık sormasa da
// e-posta doğrulaması açıkken çalışma alanı, kullanıcı metadata'sından
// sonradan kuruluyor ve o yol alanı okuyor.
const schema = registerSchema

type FormData = z.infer<typeof schema>

const TRUST = [
  'Kredi kartı gerekmez',
  'Otomatik ödeme yok',
  'Kurulum gerektirmez',
]
const TRUST_BUY = ['14 gün koşulsuz iade', 'Otomatik ödeme yok']

// Kayıt ekranındaki tanıtım, girişteki "tekrar hoş geldiniz" tonundan
// ayrılmalı: buradaki kullanıcı ürünü ilk kez kuruyor.
const REGISTER_HERO = {
  title: 'İlk ödeve 3 adım',
  steps: ['Öğrencinizi ekleyin', 'İlk ödevi verin', 'Girişi WhatsApp ile gönderin'],
}

export function RegisterForm({ choice }: { choice: PackageChoice | null }) {
  const [isPending, startTransition] = useTransition()
  const [serverError, setServerError] = useState<string | null>(null)
  // E-posta doğrulaması açıkken kayıt oturum açmaz; kullanıcıya ne
  // olduğunu ve ne yapması gerektiğini söylemek zorundayız, yoksa form
  // hiçbir şey olmamış gibi durur.
  const [verifyEmail, setVerifyEmail] = useState<string | null>(null)

  // Feature Showcase PRD §14: özellik sayfasından gelen deneme başlangıcı.
  useEffect(() => {
    const k = new URLSearchParams(window.location.search).get('k')
    if (k === 'ozellikler' || k === 'onizleme') {
      track({ event: 'trial_started_from_features', source: k, page: 'register' })
    }
  }, [])

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) })

  const onSubmit = (data: FormData) => {
    setServerError(null)
    startTransition(async () => {
      // Kaydın hangi landing bölümünden geldiği (/register?k=hero|tur|...).
      // Gönderim anında okunur: useSearchParams sayfayı Suspense'e
      // zorlardı. Biçim sunucuda doğrulanır (lib/signup-source.ts).
      const source = new URLSearchParams(window.location.search).get('k')
      const result = await registerAction(
        data.fullName,
        data.email,
        data.password,
        undefined,
        data.partnerCode,
        source,
        choice ? { paket: String(choice.studentLimit), ay: String(choice.months) } : undefined
      )
      if (result?.error) {
        setServerError(result.error)
        return
      }
      if (result?.needsVerification) setVerifyEmail(result.email ?? data.email)
    })
  }

  if (verifyEmail) {
    return (
      <AuthShell
        title="E-postanızı doğrulayın"
        description="Hesabınız oluşturuldu, son bir adım kaldı"
        footer={
          <p className="text-center text-sm text-muted-foreground">
            Doğruladıktan sonra{' '}
            <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
              giriş yapabilirsiniz
            </Link>
          </p>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{verifyEmail}</span> adresine bir
            doğrulama bağlantısı gönderdik. Bağlantıya tıkladığınızda çalışma alanınız
            kurulacak ve panelinize yönlendirileceksiniz.
          </p>
          <p className="text-sm text-muted-foreground">
            E-posta birkaç dakika içinde gelmezse spam klasörünü kontrol edin.
          </p>
        </div>
      </AuthShell>
    )
  }

  const loginHref = choice ? choiceHref('/login', choice) : '/login'

  return (
    <AuthShell
      badge={choice ? `${choice.studentLimit} öğrenciye kadar, ${choice.months === 12 ? 'yıllık' : 'aylık'}` : `${TRIAL_DAYS} gün ücretsiz`}
      badgeIcon={choice ? Check : Sparkles}
      title={choice ? 'Önce hesabınızı açın' : 'Öğrencilerinizi yönetmeye başlayın.'}
      description={
        choice
          ? 'Paketiniz bu hesaba bağlanır. Sonraki adımda ödemeyi yaparsınız.'
          : `${TRIAL_DAYS} gün boyunca tüm özellikleri ücretsiz deneyin. Kredi kartı gerekmez.`
      }
      hero={REGISTER_HERO}
      footer={
        <p className="text-center text-sm text-muted-foreground">
          Zaten hesabınız var mı?{' '}
          <Link href={loginHref} className="font-medium text-primary underline-offset-4 hover:underline">
            Giriş yap
          </Link>
        </p>
      }
    >
      {/* "30 saniyede" KALDIRILDI: ölçülmemiş bir süre vaadi (068'in
          "10 dakika" kararıyla aynı gerekçe). */}
      {/* KOÇ KAYDI OLDUĞU EN ÜSTTE YAZAR: öğrenci bu ekranı kendi girişi
          sanıp koç alanı açıyordu. Öğrenci ve veli hesap açmaz; kullanıcı
          adını ve PIN'i öğretmeninden alır. Google ile kayıt şimdilik
          kaldırıldı: koç yalnız e-postayla kaydolur. */}
      <p className="mb-5 text-sm">
        Öğrenci ya da veli misiniz? Hesap açmayın,{' '}
        <Link href="/login" className="font-medium text-primary underline underline-offset-4">
          buradan girin
        </Link>
        .
      </p>

      <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="fullName">Ad Soyad</Label>
          <Input
            id="fullName"
            type="text"
            autoComplete="name"
            aria-invalid={!!errors.fullName} aria-describedby={errors.fullName ? 'fullName-error' : undefined}
            {...register('fullName')}
          />
          {errors.fullName && (
            <p id="fullName-error" className="text-xs text-destructive">{errors.fullName.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="email">E-posta</Label>
          <Input
            id="email"
            type="email"
            placeholder="ornek@mail.com"
            autoComplete="email"
            aria-invalid={!!errors.email} aria-describedby={errors.email ? 'email-error' : undefined}
            {...register('email')}
          />
          {errors.email && (
            <p id="email-error" className="text-xs text-destructive">{errors.email.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">Şifre</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            aria-invalid={!!errors.password} aria-describedby={errors.password ? 'password-error' : undefined}
            {...register('password')}
          />
          {errors.password && (
            <p id="password-error" className="text-xs text-destructive">{errors.password.message}</p>
          )}
        </div>

        {/* ÇALIŞMA ALANI ADI SORULMUYOR: ilk kayıtta "çalışma alanı
            nedir?" sorusunu doğuruyordu ve zaten isteğe bağlıydı. Boş
            geçildiğinde sunucu adı kendisi üretiyor (064). Kullanıcı
            adı sonradan ayarlardan değiştirebilir. */}

        {/* REFERANS KODU — partner atfının ELLE girilebilen yolu.
            Kod bugüne kadar yalnız `/?ref=KOD` bağlantısından gelebiliyordu;
            partner kodunu sözlü ya da yazılı olarak paylaştığında girilecek
            bir yer yoktu ve atıf kayboluyordu.

            Opsiyonel ve son sırada: kodu olmayan kullanıcının akışını
            kesmemeli. Geçersiz kod kaydı reddetmez, sunucuda yok sayılır. */}
        <div className="space-y-2">
          <Label htmlFor="partnerCode">Referans kodu (varsa)</Label>
          <Input
            id="partnerCode"
            placeholder="ORNEK123"
            autoComplete="off"
            autoCapitalize="characters"
            aria-invalid={!!errors.partnerCode} aria-describedby={errors.partnerCode ? 'partnerCode-error' : undefined}
            {...register('partnerCode')}
          />
          {errors.partnerCode && (
            <p id="partnerCode-error" className="text-xs text-destructive">{errors.partnerCode.message}</p>
          )}
        </div>

        {serverError && (
          <p className="text-xs text-destructive">{serverError}</p>
        )}

        <Button type="submit" className="w-full" disabled={isPending}>
          {isPending && <Loader2 className="size-4 animate-spin" />}
          {choice ? 'Ödemeye geç' : TRIAL_CTA_LABEL}
        </Button>

        {/* GÜVENCE SATIRI kayıt bağlamına ait: pazarlama sayfasındaki
            GuaranteeStrip'in vaatlerini tekrar etmiyor, kaydolmadan
            hemen önceki çekinceyi karşılıyor. */}
        <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 pt-1 text-xs text-muted-foreground">
          {(choice ? TRUST_BUY : TRUST).map((item) => (
            <li key={item} className="flex items-center gap-1.5">
              <ShieldCheck aria-hidden className="size-3.5 shrink-0 text-success-foreground" />
              {item}
            </li>
          ))}
        </ul>
      </form>
    </AuthShell>
  )
}
