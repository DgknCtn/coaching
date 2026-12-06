import Link from 'next/link'
import { AtSign, Mail, MessageCircle } from 'lucide-react'
import { BRAND, contactMailto, whatsappLink, instagramLink } from '@/lib/brand'
import { BrandMark } from '@/components/shared/brand-mark'
import { registerHref } from '@/lib/signup-source'

export function Footer() {
  return (
    <footer className="border-t border-border bg-muted/20">
      <div className="mx-auto max-w-6xl px-6 py-12">
        <div className="flex flex-col md:flex-row items-center justify-between gap-8">
          {/* Logo + tagline */}
          <div className="flex flex-col items-center md:items-start gap-2">
            <Link href="/" className="flex items-center gap-2.5">
              <BrandMark size={32} />
              <span className="text-base font-semibold tracking-tight">{BRAND.name}</span>
            </Link>
            <p className="text-sm text-muted-foreground">
              Öğrenci takibini tek ekranda yönetin.
            </p>
            {/* İLETİŞİM KANALLARI.
                Footer'da yalnız e-posta vardı. Türkiye'de öğretmen ve veli
                iletişiminin çoğu WhatsApp üzerinden yürüyor; yalnız
                e-posta bırakmak, en çok kullanılan kanalı kapatmaktı.
                Sosyal bağlantılar rel="noopener" ile açılır. */}
            <div className="flex flex-col items-center gap-2 md:items-start">
              {/* Numara ya da hesap tanımlı değilse bağlantı çizilmez. */}
              {BRAND.whatsapp && BRAND.phoneDisplay && (
                <a
                  href={whatsappLink(`Merhaba, ${BRAND.name} hakkında bilgi almak istiyorum.`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  <MessageCircle className="size-4 shrink-0" aria-hidden />
                  {BRAND.phoneDisplay}
                </a>
              )}

              {BRAND.instagram && (
                <a
                  href={instagramLink()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  {/* lucide-react marka ikonları taşımıyor (telif); @ işareti
                      Instagram kullanıcı adının yanında zaten anlaşılır. */}
                  <AtSign className="size-4 shrink-0" aria-hidden />
                  {BRAND.instagram}
                </a>
              )}

              <a
                href={contactMailto(`${BRAND.name} hakkında`)}
                className="flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                <Mail className="size-4 shrink-0" aria-hidden />
                {BRAND.contactEmail}
              </a>
            </div>
          </div>

          {/* Links */}
          <nav className="flex flex-wrap justify-center gap-6">
            <Link
              href="/ozellikler"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Özellikler
            </Link>
            {/* Feature Showcase PRD §7.1: rol bazlı özellik bağlantıları. */}
            <Link
              href="/ozellikler#ogretmen"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Öğretmen özellikleri
            </Link>
            <Link
              href="/ozellikler#ogrenci"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Öğrenci özellikleri
            </Link>
            <Link
              href="/ozellikler#veli"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Veli özellikleri
            </Link>
            <Link
              href="/#nasil-calisir"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Nasıl Çalışır
            </Link>
            <Link
              href="/demo"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Demo
            </Link>
            <Link
              href="/blog"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Blog
            </Link>
            <Link
              href="/login"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Giriş yap
            </Link>
            <Link
              href={registerHref('footer')}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Kayıt Ol
            </Link>
            {/* Hukuki metinler footer'da olmak zorunda: KVKK aydınlatma
                metninin her sayfadan erişilebilir olması gerekiyor. */}
            <Link
              href="/gizlilik"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Gizlilik ve KVKK
            </Link>
            <Link
              href="/kosullar"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Kullanım Koşulları
            </Link>
            {/* Mesafeli satış üçlüsü (056): internet üzerinden tüketiciye
                satış yapıldığı sürece bu üçünün her sayfadan erişilebilir
                olması zorunlu. */}
            <Link
              href="/mesafeli-satis"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Mesafeli Satış
            </Link>
            <Link
              href="/on-bilgilendirme"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Ön Bilgilendirme
            </Link>
            <Link
              href="/iade"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              İade ve İptal
            </Link>
          </nav>
        </div>

        {/* Bottom */}
        <div className="mt-8 pt-6 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>© {BRAND.since} {BRAND.name}. Tüm hakları saklıdır.</span>
          <span>Öğretmen ve koçlar için öğrenci takip platformu</span>
        </div>
      </div>
    </footer>
  )
}
