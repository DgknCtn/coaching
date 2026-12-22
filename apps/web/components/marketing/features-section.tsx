import { GraduationCap, BookOpen, Users, Check } from 'lucide-react'
import { STATUS_LABEL } from '@/lib/student-status'
import { SectionHeading } from './section-heading'

const roles = [
  {
    id: 'koc',
    role: 'Koç',
    tagline: 'Sınıfınızı bir bakışta görün',
    Icon: GraduationCap,
    description:
      'Tüm öğrencilerinizi tek ekrandan yönetin. Kimin neden takibe ihtiyacı olduğunu, gerekçesiyle birlikte erkenden görün.',
    features: [
      'Tek ekranda ödev: kitap seçin, sayfa aralığı yazın, yayımlayın',
      'Haftalık Akış: haftanın yükü, tempo ve tek son teslim',
      'Teslimleri onaylama — ilerlemeye yalnız onaylı iş sayılır',
      // ÜRÜNÜN DURUM SÖZLÜĞÜ (lib/student-status.ts) — elle yazılmıyor.
      // Önceden "Kritik / Dikkat / İyi" yazıyordu; üründe olmayan bir üçlü.
      `Durum ve nedeni: ${Object.values(STATUS_LABEL).join(' / ')}`,
      'Ders & Görüşmeler: Google Takvim bağlantısı, sonuç ve telafi',
      'Finans: öğrenci başına cari hesap, ödemeler ve giderler',
      'Hazır WhatsApp metinleri: ödev, ders hatırlatması, ödev yoklaması',
      'Öğrenciye ve veliye kullanıcı adı + PIN — e-posta gerekmez',
    ],
  },
  {
    id: 'ogrenci',
    role: 'Öğrenci',
    tagline: 'Odaklan, ilerle, başar',
    Icon: BookOpen,
    description:
      "Haftam'da bu haftanın işini, resmi son teslimini ve kendi planını tek ekranda gör.",
    features: [
      'Haftam: haftanın yükü ve resmi son teslim',
      'İşleri günlere kendin dağıt; gün notu ve kişisel ajanda',
      'Tek dokunuşla teslim, öğretmenin notu görünür',
      'Kitap ilerleme çubuğu',
      'Telefonda ana ekrana eklenir, uygulama gibi açılır',
      "PIN'ini unutursa giriş ekranından öğretmenine bildirir",
    ],
  },
  {
    id: 'veli',
    role: 'Veli',
    tagline: 'Çocuğunuzun ilerlemesini kendiniz görün',
    Icon: Users,
    // BİLDİRİM SİSTEMİ YOK — kod tabanında e-posta ya da push gönderen
    // hiçbir şey bulunmuyor. Önceki metin "geciken ödev bildirimleri" ve
    // "kritik anlarda haberdar olun" diyerek olmayan bir özelliği vaat
    // ediyordu. Veli panele girip bakar; dil buna göre.
    description:
      'Çocuğunuzun gelişimini kendi panelinizden izleyin. Geciken ödevleri ve ilerlemeyi öğretmenle aynı veriden görün.',
    features: [
      'Teslim edilen ve öğretmen onaylı çalışmalar ayrı ayrı',
      'Geciken ödevleri panelde görme',
      'Kitap ilerleme takibi',
      'Birden fazla öğrenci desteği',
      'Ödeme yaptığını tek dokunuşla bildirme',
      'Öğretmenin verdiği kullanıcı adı + PIN ile giriş',
    ],
  },
]

export function FeaturesSection() {
  return (
    <section id="roller" className="scroll-mt-16 px-6 py-20 md:py-28">
      <div className="mx-auto max-w-6xl">
        <SectionHeading
          eyebrow="Roller"
          title="Öğretmen yönetir. Öğrenci uygular. Veli takip eder."
          description="Herkes aynı veriyi görür, herkes kendi ekranından takip eder."
        />

        <div className="mt-14 grid gap-4 sm:grid-cols-2 md:grid-cols-3">
          {roles.map((r) => (
            <div
              key={r.id}
              // Footer'daki /ozellikler#ogretmen · #ogrenci · #veli hedefleri.
              id={r.id === 'koc' ? 'ogretmen' : r.id}
              className="flex scroll-mt-32 flex-col rounded-lg border bg-card p-6 transition-colors hover:border-primary/40 hover:bg-muted/40"
            >
              <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10">
                <r.Icon className="size-4 text-primary" />
              </span>
              <p className="mt-4 text-sm text-muted-foreground">{r.role}</p>
              <h3 className="mt-1 text-sm font-semibold leading-snug">{r.tagline}</h3>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                {r.description}
              </p>

              <ul className="mt-6 space-y-2">
                {r.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-success-foreground" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
