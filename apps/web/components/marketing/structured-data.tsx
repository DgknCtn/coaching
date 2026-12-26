import { BRAND, siteUrl, absoluteUrl } from '@/lib/brand'
import { HOME_FAQS } from './faq-section'
import type { LicensePackage } from '@iz/shared/license-packages'
import { loadPricingConfig } from '@/lib/billing/pricing-config'
import { loadPackages } from '@/lib/billing/packages'

/**
 * YAPILANDIRILMIŞ VERİ (JSON-LD).
 *
 * NEDEN: arama sonucunda ürünün ne olduğu, kim tarafından sunulduğu ve
 * fiyatı ayrı bir kart olarak görünebiliyor. Bunlar sayfada zaten yazıyor
 * ama arama motoru metinden çıkarmak zorunda kalıyordu; JSON-LD aynı
 * bilgiyi tahmine yer bırakmadan veriyor.
 *
 * FİYAT UYDURULMAZ: lib/billing/pricing.ts'ten okunuyor. Sayfada bir
 * fiyat, yapılandırılmış veride başka bir fiyat olması Google tarafından
 * yaptırım sebebi — ve kullanıcıya karşı da yanlış.
 */
export async function StructuredData() {
  // Fiyat yönetimden düzenlenir (185); yayımlanan teklif aynı satırdan.
  const [pricing, packages] = await Promise.all([loadPricingConfig(), loadPackages()])
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${siteUrl()}/#organization`,
        name: BRAND.name,
        url: siteUrl(),
        logo: absoluteUrl('/icons/icon-512.png'),
        email: BRAND.contactEmail,
        // Instagram hesabı tanımlı değilse sameAs hiç yazılmaz.
        ...(BRAND.instagram ? { sameAs: [`https://instagram.com/${BRAND.instagram}`] } : {}),
      },
      {
        '@type': 'WebSite',
        '@id': `${siteUrl()}/#website`,
        url: siteUrl(),
        name: BRAND.name,
        inLanguage: 'tr-TR',
        publisher: { '@id': `${siteUrl()}/#organization` },
      },
      {
        '@type': 'SoftwareApplication',
        name: BRAND.name,
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'Web',
        description: BRAND.tagline,
        url: siteUrl(),
        publisher: { '@id': `${siteUrl()}/#organization` },
        offers: packages ? packageOffers(packages) : offerFor(pricing.basePerStudentMonthKurus),
        // Ürün turundaki ekranlarla aynı liste (landing yenilemesi 27.11.2026).
        featureList: [
          'Öğrenci ödev takibi ve öğretmen onaylı ilerleme',
          'Kitap Haritası: test ve sayfa düzeyinde kitap takibi',
          'Öğrenci haftalık planı (Haftam) ve telefondan teslim',
          'Veli paneli: onaylı ilerleme ve geciken ödevler',
          'Ders & Görüşmeler ve Google Takvim entegrasyonu',
          'Öğrenci başına cari hesap ve ödeme takibi',
          'Hazır WhatsApp metinleri',
          'E-postasız öğrenci ve veli girişi (kullanıcı adı + PIN)',
        ],
      },
      // SSS — sayfadaki listenin AYNISI (faq-section.tsx). Arama sonucunda
      // soru-cevap olarak görünebilir; ayrı bir kopya tutulmuyor.
      {
        '@type': 'FAQPage',
        '@id': `${siteUrl()}/#faq`,
        mainEntity: HOME_FAQS.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      },
    ],
  }

  return (
    <script
      type="application/ld+json"
      // İçerik tamamen sunucuda, sabit verilerden üretiliyor; kullanıcı
      // girdisi yok. JSON.stringify ayrıca `<` kaçışını gerektirmeyen
      // güvenli bir çıktı veriyor.
      // `<` yine de kaçırılır: SSS metni ileride `</script>` içerse bile
      // betik bloğundan çıkılamaz.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
    />
  )
}

/**
 * Fiyat SABİT BİR TUTAR DEĞİL: öğrenci sayısı × ay üzerinden hesaplanıyor
 * (bkz. lib/billing/pricing.ts). Bu yüzden tek bir `price` yazmak yanlış
 * olurdu — `UnitPriceSpecification` tam da bunun için var: birim, "bir
 * öğrenci, bir ay".
 *
 * Kuruş tam sayısı yalnız burada, gösterim anında liraya çevriliyor.
 */
const offerFor = (basePerStudentMonthKurus: number) => ({
  '@type': 'Offer',
  priceCurrency: 'TRY',
  priceSpecification: {
    '@type': 'UnitPriceSpecification',
    price: String(basePerStudentMonthKurus / 100),
    priceCurrency: 'TRY',
    unitText: 'öğrenci/ay',
    referenceQuantity: {
      '@type': 'QuantitativeValue',
      value: 1,
      unitText: 'öğrenci/ay',
    },
  },
})

/** Paketler (204): her paket × dönem ayrı teklif; tutarlar sayfadakiyle aynı. */
const packageOffers = (packages: LicensePackage[]) =>
  packages.flatMap(p =>
    ([['aylık', p.monthlyKurus], ['yıllık', p.yearlyKurus]] as const).map(([period, kurus]) => ({
      '@type': 'Offer',
      name: `${p.studentLimit} öğrenciye kadar, ${period}`,
      priceCurrency: 'TRY',
      price: String(kurus / 100),
    }))
  )
