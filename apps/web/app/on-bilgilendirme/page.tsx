import type { Metadata } from 'next'
import { loadPricingConfig } from '@/lib/billing/pricing-config'
import { loadPackages } from '@/lib/billing/packages'
import Link from 'next/link'
import { LegalShell, LegalHeading } from '@/components/marketing/legal-shell'
import { BRAND } from '@/lib/brand'
import { TRIAL_DAYS } from '@/lib/plans'
import {
  MAX_SELF_SERVICE_STUDENTS,
  MAX_MONTHS,
  formatKurus,
  quote,
  VAT_RATE,
} from '@/lib/billing/pricing'
import { formatPercent } from '@/lib/format'

// ÖN BİLGİLENDİRME FORMU — TASLAK.
//
// ZORUNLU: Mesafeli Sözleşmeler Yönetmeliği, satıştan ÖNCE tüketiciye
// belirli bilgilerin verilmesini şart koşuyor. Bu form o bilgileri
// taşır ve mesafeli satış sözleşmesinden AYRI bir belgedir — ikisini
// tek sayfada birleştirmek yaygın ama yönetmeliğe uygun değil.
//
// UYARI: teknik olarak doğru (fiyatlar ve süreler koddan okunuyor) ama
// HUKUKİ İNCELEMEDEN GEÇMEMİŞTİR. Satıcı kimlik bilgileri şirket
// kurulduğunda doldurulmalı.
//
// SATICI BİLGİLERİ EKSİK: şirket henüz kurulmadığı için unvan, adres,
// vergi dairesi ve MERSİS alanları yer tutucu. BU HÂLİYLE SATIŞA
// AÇILMAMALIDIR — eksik satıcı bilgisi, sözleşmeyi tüketici lehine
// sakatlar.

export const metadata: Metadata = {
  title: 'Ön Bilgilendirme Formu',
  description: 'Satın alma öncesi bilinmesi gereken bilgiler: hizmet, fiyat, ödeme ve cayma hakkı.',
}

export default async function PreliminaryInfoPage() {
  // Fiyat yönetimden düzenlenir (185); form güncel tabloyu yazar.
  const [pricing, packages] = await Promise.all([loadPricingConfig(), loadPackages()])
  return (
    <LegalShell title="Ön Bilgilendirme Formu" updatedAt="4 Eylül 2026">
      <p>
        Bu form, Mesafeli Sözleşmeler Yönetmeliği uyarınca, satın alma işleminden önce
        bilmeniz gereken bilgileri içerir.
      </p>

      <LegalHeading>Satıcı bilgileri</LegalHeading>
      <div className="rounded-md border border-warning-border bg-warning-subtle px-4 py-3 text-sm text-warning-foreground">
        Bu alan, ticari faaliyet başlamadan önce gerçek unvan, adres, vergi dairesi,
        vergi numarası ve MERSİS bilgileriyle doldurulacaktır. Alan doldurulmadan
        ödeme alınmamalıdır.
      </div>
      <ul className="ml-5 list-disc space-y-2">
        <li>Unvan: —</li>
        <li>Adres: —</li>
        <li>Vergi dairesi / numarası: —</li>
        <li>
          E-posta:{' '}
          <a
            href={`mailto:${BRAND.contactEmail}`}
            className="text-primary underline underline-offset-4"
          >
            {BRAND.contactEmail}
          </a>
        </li>
      </ul>

      <LegalHeading>Hizmetin niteliği</LegalHeading>
      <p>
        {BRAND.name}, internet üzerinden sunulan bir yazılım hizmetidir (SaaS). Fiziksel
        bir ürün teslimatı yoktur; hizmet, ödeme onaylandığı anda kullanıma açılır.
        Hizmet bir eğitim kurumu faaliyeti değildir ve akademik sonuç garantisi vermez.
      </p>

      <LegalHeading>Fiyatlar</LegalHeading>
      <p>
        Tutarlar <strong className="text-foreground">KDV dahildir</strong> (
        {formatPercent(Math.round(VAT_RATE * 100))}). Kargo veya teslimat bedeli yoktur.
      </p>
      {packages ? (
        <>
          <p>
            Fiyat, seçtiğiniz <strong className="text-foreground">pakete</strong> (aynı anda takip
            edebileceğiniz en fazla öğrenci sayısı) ve{' '}
            <strong className="text-foreground">süreye</strong> (1 ay ya da 12 ay) göre belirlenir:
          </p>
          <ul className="ml-5 list-disc space-y-2">
            {packages.map(p => (
              <li key={p.studentLimit}>
                {p.studentLimit} öğrenciye kadar: 1 ay {formatKurus(p.monthlyKurus)}, 12 ay{' '}
                {formatKurus(p.yearlyKurus)}
              </li>
            ))}
            <li>{packages[packages.length - 1].studentLimit} üzeri öğrenci: fiyat görüşmeye tabidir.</li>
          </ul>
          <p>
            Aynı paketler mobil uygulamadan da alınabilir. O satın almada ödemeyi, yenilemeyi ve iadeyi App Store ya da
            Google Play kendi koşullarıyla yürütür; bu form web sitesinden yapılan satın almayı kapsar.
          </p>
        </>
      ) : (
        <>
          <p>
            Fiyat, seçtiğiniz <strong className="text-foreground">öğrenci sayısı</strong>{' '}
            ve <strong className="text-foreground">kullanım süresine</strong> göre
            hesaplanır. Taban birim fiyat{' '}
            <strong className="text-foreground">
              {formatKurus(pricing.basePerStudentMonthKurus)} / öğrenci / ay
            </strong>
            &apos;dır; öğrenci sayısı ve süre arttıkça birim fiyat kademeli olarak düşer.
            Süre en fazla {MAX_MONTHS} ay seçilebilir.
          </p>
          <p>Örnek tutarlar:</p>
          <ul className="ml-5 list-disc space-y-2">
            <li>
              1 öğrenci · 1 ay — {formatKurus(quote(1, 1, pricing).grossKurus)}
            </li>
            <li>
              10 öğrenci · 12 ay — {formatKurus(quote(10, 12, pricing).grossKurus)} (öğrenci başına
              ayda {formatKurus(quote(10, 12, pricing).perStudentPerMonthKurus)})
            </li>
            <li>
              {MAX_SELF_SERVICE_STUDENTS} üzeri öğrenci — fiyat görüşmeye tabidir.
            </li>
          </ul>
        </>
      )}
      <p>
        Bir partner bağlantısı ya da referans koduyla kaydolduysanız, ilk lisans
        ödemenizde o partnere tanımlı oranda indirim uygulanır; indirim satın alma
        ekranında kod ve tutarıyla ayrıca gösterilir.
      </p>
      <p>
        Satın alma ekranında, ödemeden önce ödeyeceğiniz kesin tutar gösterilir.
      </p>

      <LegalHeading>Ödeme</LegalHeading>
      <p>
        Ödeme, kredi veya banka kartı ile ödeme kuruluşunun güvenli sayfası üzerinden
        <strong className="text-foreground"> tek çekim</strong> olarak alınır; taksit
        seçeneği bulunmamaktadır. Kart bilgileriniz {BRAND.name} sistemlerine iletilmez
        ve saklanmaz; kart, ödeme kuruluşunda saklanır.
      </p>

      <LegalHeading>Ödemenin tek çekim olması</LegalHeading>
      <p>
        Lisans bedeli <strong className="text-foreground">tek seferde</strong> tahsil
        edilir ve <strong className="text-foreground">otomatik yenilenmez</strong>.
        Kartınız saklanmaz; süre bitiminde kendiliğinden hiçbir tahsilat yapılmaz.
      </p>
      <p>
        Lisans süresi dolmadan önce hatırlatma yapılır. Devam etmek isterseniz yeni
        bir lisans alırsınız; almazsanız çalışma alanı erişime kapanır ve verileriniz
        silinmeden saklanır.
      </p>

      <LegalHeading>Abonelik süresi ve yenileme</LegalHeading>
      <p>
        Yeni hesaplar {TRIAL_DAYS} günlük ücretsiz deneme ile başlar. Aylık abonelik her
        ay, yıllık paket her yıl yenilenir.
        Aboneliğinizi dilediğiniz zaman panelden iptal edebilirsiniz; iptalde erişiminiz
        ödediğiniz dönemin sonuna kadar devam eder.
      </p>

      <LegalHeading>Cayma hakkı</LegalHeading>
      <p>
        Mesafeli Sözleşmeler Yönetmeliği&apos;nin 15. maddesi uyarınca, hizmetin ifasına
        tüketicinin onayı ile başlanan hizmet sözleşmelerinde cayma hakkı
        kullanılamamaktadır. Buna rağmen{' '}
        <Link href="/iade" className="text-primary underline underline-offset-4">
          iade koşullarımız
        </Link>{' '}
        yönetmeliğin zorunlu kıldığından daha geniş bir iade imkânı tanır.
      </p>

      <LegalHeading>Şikâyet ve uyuşmazlık</LegalHeading>
      <p>
        Talepleriniz için önce{' '}
        <a
          href={`mailto:${BRAND.contactEmail}`}
          className="text-primary underline underline-offset-4"
        >
          {BRAND.contactEmail}
        </a>{' '}
        adresine yazabilirsiniz. Uyuşmazlık hâlinde, Ticaret Bakanlığı&apos;nca her yıl
        belirlenen parasal sınırlar çerçevesinde tüketicinin yerleşim yerindeki Tüketici
        Hakem Heyetleri ve Tüketici Mahkemeleri yetkilidir.
      </p>
    </LegalShell>
  )
}
