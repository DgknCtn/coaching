import { BRAND } from '@/lib/brand'

// KURUCU NOTU. Ad ve fotoğraf, kurucunun onayı alınınca eklenir (K-W4).
// Sayfanın tek koyu turuncu bölümü.

export function FounderSection() {
  return (
    <section className="bg-primary px-6 py-16 text-primary-foreground md:py-20">
      <figure className="mx-auto max-w-3xl">
        <blockquote className="font-heading text-xl font-semibold leading-snug text-pretty sm:text-3xl">
          “{BRAND.name}&apos;i bir yazılım şirketi olarak değil, bir matematik öğretmeni olarak yaptım. Öğrencilerimin ödevlerini WhatsApp
          mesajlarında, kitap takibini defterde, velilerin sorularını telefonda kovalamaktan yorulmuştum.”
        </blockquote>
        <figcaption className="mt-5 text-sm">{BRAND.name}&apos;in Kurucu Ortağı, Matematiğin Mühendisi</figcaption>
      </figure>
    </section>
  )
}
