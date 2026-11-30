import type { Metadata } from 'next'
import Link from 'next/link'
import { LegalShell, LegalHeading } from '@/components/marketing/legal-shell'
import { BRAND } from '@/lib/brand'

// HESAP SİLME — oturumsuz açılan sayfa (Google Play "Delete account URL",
// Apple 5.1.1(v); docs/mobile-plan.md §4.2). Uygulamadaki akışla aynı:
// talep, 30 gün bekleme, iptal hakkı, sonra silme (053, 172).

export const metadata: Metadata = {
  title: 'Hesap silme',
  description: `${BRAND.name} hesabınızın ve verilerinizin silinmesini nasıl talep edersiniz.`,
}

export default function AccountDeletionPage() {
  return (
    <LegalShell title="Hesap silme" updatedAt="30 Kasım 2026">
      <p>
        {BRAND.name} hesabınızın ve verilerinizin silinmesini uygulamanın içinden
        talep edebilirsiniz. Talep açıldığı anda hiçbir veri silinmez:{' '}
        <strong className="text-foreground">30 günlük bekleme penceresi</strong>{' '}
        başlar ve bu sürede talebi iptal edebilirsiniz. Pencere dolunca silme
        yürütülür.
      </p>

      <LegalHeading>Öğrenci</LegalHeading>
      <p>
        Uygulamada <strong className="text-foreground">Profil › Hesabımı sil</strong>.
        Öğrenci kaydınız ve ona bağlı veriler (ödevler, Haftam, Hata Defteri ve
        fotoğrafları, soru kayıtları) silinir. Öğretmeniniz talebi görür.
      </p>

      <LegalHeading>Veli</LegalHeading>
      <p>
        Uygulamada <strong className="text-foreground">Hesap › Hesabımı sil</strong>.
        Veli hesabınız ve üyeliğiniz silinir; çocuğunuzun öğrenci kaydı silinmez.
        Onun için öğretmeninizle görüşün.
      </p>

      <LegalHeading>Öğretmen</LegalHeading>
      <p>
        Çalışma alanının sahibiyseniz web&apos;de{' '}
        <strong className="text-foreground">Ayarlar › Hesap ve veri</strong> ya da
        uygulamada <strong className="text-foreground">Daha › Hesap ve veri</strong>:
        çalışma alanının ve içindeki bütün verinin silinmesini talep edersiniz.
        Sahip değilseniz uygulamada{' '}
        <strong className="text-foreground">Hesap › Hesabımı sil</strong>: hesabınız ve
        üyeliğiniz silinir, çalışma alanının verisi kalır.
      </p>

      <LegalHeading>Giriş yapamıyorsanız</LegalHeading>
      <p>
        Kayıtlı e-posta adresinizden ya da öğretmeniniz aracılığıyla{' '}
        <strong className="text-foreground">{BRAND.contactEmail}</strong> adresine
        &quot;Hesap silme talebi&quot; konulu bir e-posta gönderin. Kimliğinizi
        doğruladıktan sonra talebi aynı koşullarla açarız.
      </p>

      <LegalHeading>Saklanan kayıtlar</LegalHeading>
      <p>
        Denetim kayıtları ve yasal saklama yükümlülüğü bulunan ödeme kayıtları,
        kişisel veri içermeyecek şekilde anonimleştirilerek saklanabilir. Yedekler
        30 gün sonra kendiliğinden silinir. Ayrıntı için{' '}
        <Link href="/gizlilik" className="underline underline-offset-4">
          Gizlilik ve KVKK Aydınlatma Metni
        </Link>
        .
      </p>
    </LegalShell>
  )
}
