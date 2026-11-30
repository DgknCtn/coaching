import type { Metadata } from 'next'
import Link from 'next/link'
import { LegalShell, LegalHeading } from '@/components/marketing/legal-shell'
import { BRAND } from '@/lib/brand'

// MOBİL DESTEK — App Store ve Google Play "Support URL" (oturumsuz;
// docs/mobile-plan.md §4.2). Satışla ilgili bağlantı yok (3.1.1).

export const metadata: Metadata = {
  title: 'Destek',
  description: `${BRAND.name} uygulaması için yardım ve iletişim.`,
}

export default function MobileSupportPage() {
  return (
    <LegalShell title="Destek" updatedAt="30 Kasım 2026">
      <p>
        {BRAND.name}, öğretmen ve koçların öğrencilerini takip ettiği bir eğitim
        yönetim aracıdır. Hesaplar öğretmen ya da kurum tarafından oluşturulur.
      </p>

      <LegalHeading>Giriş</LegalHeading>
      <p>
        Öğretmenler e-posta ve şifreyle; öğrenci ve veliler öğretmenin verdiği
        kullanıcı adı ve 6 haneli PIN ile girer. PIN&apos;inizi unuttuysanız giriş
        ekranındaki &quot;PIN&apos;imi unuttum&quot; ile öğretmeninize yenileme
        talebi gönderin.
      </p>

      <LegalHeading>İletişim</LegalHeading>
      <p>
        Öğretmenler uygulamada <strong className="text-foreground">Daha › Destek</strong>{' '}
        bölümünden talep açabilir. Herkes{' '}
        <strong className="text-foreground">{BRAND.contactEmail}</strong> adresine
        yazabilir; genellikle bir iş günü içinde yanıt veririz.
      </p>

      <LegalHeading>Hesap ve gizlilik</LegalHeading>
      <p>
        <Link href="/hesap-silme" className="underline underline-offset-4">
          Hesap silme
        </Link>
        {' · '}
        <Link href="/gizlilik" className="underline underline-offset-4">
          Gizlilik ve KVKK Aydınlatma Metni
        </Link>
        {' · '}
        <Link href="/kosullar" className="underline underline-offset-4">
          Kullanım Koşulları
        </Link>
      </p>
    </LegalShell>
  )
}
