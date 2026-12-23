import Link from 'next/link'
import { ArrowRight, Circle } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// KURULUM ADIMLARI (Faz 4).
//
// SORUN: kayıt bir çalışma alanı açıyordu ama başka hiçbir şey
// oluşturmuyordu — dönem yok, kitap yok, öğrenci yok. Yeni kullanıcı
// bütün sayaçları sıfır olan bir panele bakıyor ve nereden başlayacağını
// gösteren hiçbir şey görmüyordu. Ücretli bir üründe ilk beş dakika
// dönüşümü belirler.
//
// SIRA GERÇEK BİR BAĞIMLILIK: dönem olmadan kitap atanamaz, kitap
// olmadan ödev verilemez. Bu yüzden numaralandırma burada süs değil,
// bilgi — adımlar gerçekten birbirine dayanıyor.
//
// TAMAMLANINCA KAYBOLUR. Kalıcı bir "başlangıç rehberi" kartı, işini
// kurmuş kullanıcıya her gün bitmiş bir işi hatırlatır.

export interface OnboardingState {
  hasStudent: boolean
  /** Alanda en az bir aktif öğrenci ya da veli hesabı var. */
  hasHomework: boolean
  hasMemberLogin: boolean
}

interface Step {
  title: string
  description: string
  href: string
  cta: string
  done: boolean
}

export function OnboardingChecklist({
  state,
  firstStudentId,
}: {
  state: OnboardingState
  /**
   * Ödev sayfası bir öğrenciye bağlı; dördüncü adımın hedefi bu id ile
   * kuruluyor. Öğrenci yokken null gelir — o durumda zaten "öğrenci
   * ekleyin" sıradaki adım, ödev düğmesi hiç render edilmez.
   */
  firstStudentId?: string | null
}) {
  const student = firstStudentId ? `/teacher/students/${firstStudentId}` : null
  const steps: Step[] = [
    {
      title: 'Öğrencinizi ekleyin',
      description: 'Adı yeterli. Gerisini sonra tamamlarsınız.',
      href: '/teacher/students/new',
      cta: 'Öğrenci ekle',
      done: state.hasStudent,
    },
    {
      title: 'İlk ödevi verin',
      description: 'Kitabı ödev ekranında seçersiniz. Haftası kendiliğinden açılır.',
      href: student ? `${student}/homework/new` : '/teacher/students',
      cta: 'Ödev ver',
      done: state.hasHomework,
    },
    {
      title: 'Girişi gönderin',
      description: 'Kullanıcı adı ve PIN oluşturup WhatsApp ile iletin.',
      href: firstStudentId ? `/teacher/ilk-hafta/${firstStudentId}` : '/teacher/students',
      cta: 'Girişi gönder',
      done: state.hasMemberLogin,
    },
  ]

  if (steps.every(s => s.done)) return null

  const doneCount = steps.filter(s => s.done).length

  // TAMAMLANAN ADIM LİSTELENMEZ.
  //
  // Kart dört adımın hepsi bitene kadar duruyor; önceden tamamlananları
  // da üstü çizili olarak listeliyordu. Öğrencisini çoktan eklemiş bir
  // koç panelinde "Öğrencinizi ekleyin" satırını görmeye devam ediyor ve
  // bunu haklı olarak bir hata sanıyordu — üstü çizili olması, yazının
  // orada olmasını açıklamıyor.
  //
  // Sayaç kalıyor: kaç adımın bittiği bilgisi kayboluyorsa kart da
  // ilerleme hissi vermez.
  const remaining = steps.filter(s => !s.done)

  return (
    <section
      aria-labelledby="kurulum-basligi"
      className="overflow-hidden rounded-[20px] border bg-card"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b px-5 py-4">
        <h2 id="kurulum-basligi" className="text-base font-semibold tracking-tight">
          İlk ödeve 3 adım
        </h2>
        <p className="text-xs tabular-nums text-muted-foreground">
          {doneCount} / {steps.length} adım tamam
        </p>
      </div>

      <ol className="divide-y">
        {remaining.map((step, index) => {
          // Sıradaki iş: kalanların İLKİ. Kullanıcı hangi adıma
          // odaklanacağını aramak zorunda kalmamalı.
          const isNext = index === 0
          return (
            <li
              key={step.title}
              className="flex flex-wrap items-start gap-x-4 gap-y-3 px-5 py-4"
            >
              <span className="mt-0.5 shrink-0">
                <Circle
                  className={cn(
                    'size-5',
                    isNext ? 'text-primary' : 'text-muted-foreground/40'
                  )}
                />
              </span>

              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{step.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{step.description}</p>
              </div>

              {/* Yalnız SIRADAKİ adımda düğme: üç düğme birden göstermek
                  "hangisinden başlayayım?" sorusunu geri getirir. */}
              {isNext && (
                <Link
                  href={step.href}
                  className={buttonVariants({ size: 'sm', className: 'shrink-0' })}
                >
                  {step.cta}
                  <ArrowRight className="size-4" />
                </Link>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
