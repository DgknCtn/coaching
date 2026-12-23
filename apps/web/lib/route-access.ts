// ROTA ERİŞİM KARARLARI — middleware'in saf (ağ kullanmayan) kısmı.
// Ayrı dosyada, çünkü rol × rota matrisi (tests/route-access.test.ts)
// bunları oturum ve veritabanı olmadan sınar (İnceleme raporu §5.3).
// Middleware Edge'de çalışır: buraya Node API'si girmez.

/**
 * Giriş gerektirmeyen herkese açık rotalar (tam eşleşme veya segment sınırı).
 *
 * SIRA ÖNEMLİ: bu karar artık auth çağrısından ÖNCE veriliyor. Eskiden
 * `supabase.auth.getUser()` koşulsuz çalışıyor, sonuç ancak aşağıda
 * kullanılıyordu; yani ana sayfayı açan, gizlilik metnini okuyan ya da
 * ödeme callback'i atan HER istek Supabase Auth sunucusuna bir HTTP turu
 * ödüyordu — oturumu olmayan ziyaretçiler için tamamen boşuna.
 */
export function isPublicPath(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/demo' ||
    // ÖZELLİK SAYFASI (Feature Showcase PRD): tanıtım sayfası, alıcı adayı
    // okur. Paylaşım görseli de ayrı bir adres (bkz. /opengraph-image notu).
    pathname === '/ozellikler' ||
    /^\/ozellikler\/[a-z0-9-]+$/.test(pathname) ||
    pathname === '/ozellikler/opengraph-image' ||
    // Arama niyeti sayfaları (§6.3).
    pathname === '/lgs-kocluk-takip' ||
    pathname === '/yks-kocluk-programi' ||
    pathname === '/ozel-ders-ogrenci-takip' ||
    pathname === '/forgot-password' ||
    pathname === '/api/health' ||
    // ARAMA MOTORU VE PAYLAŞIM VARLIKLARI.
    //
    // robots.txt ve sitemap.xml matcher'daki uzantı listesiyle zaten
    // dışarıda; /opengraph-image DEĞİLDİ ve oturum istendiği için
    // /login'e 307 dönüyordu. Sonuç: WhatsApp'ta paylaşılan her bağlantı
    // görselsiz görünüyordu — görsel isteğini atan Meta/X sunucusunun
    // oturumu yok ve olamaz da.
    // BLOG: ÖNEK EŞLEŞMESİ ŞART, TAM EŞLEŞME YETMEZ.
    //
    // Bu dosyadaki diğer tüm public yollar tam eşleşme ('/gizlilik' gibi)
    // çünkü hepsi tek bir sayfa. Blog ise /blog ve /blog/<adres> olmak
    // üzere SINIRSIZ sayıda adres. Yalnız '/blog' yazılsaydı her YAZI
    // oturumsuz ziyaretçi için /login'e 307 dönerdi — yani blogun
    // tamamı erişilemez olurdu ve ana sayfa çalıştığı için bu fark
    // edilmezdi. Aynı hata bu dosyada bir kez /opengraph-image ile
    // yaşandı (aşağıdaki not).
    pathname === '/blog' ||
    pathname.startsWith('/blog/') ||
    // Koçun tanıtım sayfası (203): yalnız /koc/<adres>.
    /^\/koc\/[a-z0-9-]+$/.test(pathname) ||
    pathname === '/opengraph-image' ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml' ||
    // HUKUKİ METİNLER: bunların herkese açık olması yasal zorunluluk ve
    // zaten alıcı ADAYI okur — oturumu olmayan ziyaretçi. Footer'dan
    // tıklayan ziyaretçi /login'e düşüyordu.
    pathname === '/gizlilik' ||
    pathname === '/kosullar' ||
    pathname === '/mesafeli-satis' ||
    pathname === '/on-bilgilendirme' ||
    pathname === '/iade' ||
    // Mağaza zorunlu adresleri (Play hesap silme URL'si, destek URL'si).
    pathname === '/hesap-silme' ||
    pathname === '/destek-mobil' ||
    // Veli haftalık özetini kapatma (182): bağlantı e-postadan gelir,
    // yetki imzada; oturum istenseydi veli çıkamazdı.
    pathname === '/bildirim-iptal' ||
    // ÖDEME UÇLARI: sağlayıcı OTURUMSUZ POST atar. Buraya oturum şartı
    // koymak, callback'i /login'e yönlendirip hiçbir ödemenin
    // kapanmaması demekti. Kimlik doğrulaması bu uçların İÇİNDE
    // yapılıyor: imza doğrulaması ve sağlayıcıya sorma.
    pathname.startsWith('/api/billing/') ||
    // Supabase auth e-posta bağlantılarının döndüğü callback; oturumu burada
    // kuruyoruz, dolayısıyla giriş kontrolünden muaf olmalı.
    pathname.startsWith('/auth/') ||
    // Öğrenci/veli girişi (kullanıcı adı + PIN ya da davet e-postası)
    // oturumsuz açılır. /giris/ogrenci eski adres; /giris'e yönlenir.
    pathname === '/giris' ||
    pathname === '/giris/ogrenci' ||
    pathname.startsWith('/invite/')
  )
}

// Rol bazlı panel koruması: bir kullanıcının rolüne ait olmayan panele
// girmesini engelle ve doğru paneline yönlendir (getXContext'in /login'e
// atmasından daha iyi UX + ek savunma katmanı).
//
// 'assistant' KALDIRILDI (051): rol şemada vardı ama fiilen kırıktı —
// middleware onu buraya alıyor, getTeacherContext ise reddedip
// /login'e atıyordu. Yarım bir rol, yarım bir yetkilendirmedir.
export const ROLE_AREAS = [
  { prefix: '/teacher', roles: ['owner', 'teacher'] },
  { prefix: '/student', roles: ['student'] },
  { prefix: '/parent', roles: ['parent'] },
] as const

export type RoleArea = (typeof ROLE_AREAS)[number]

/** Rol alanı olan bir panel mi? (/teacher, /student, /parent) */
export function areaFor(pathname: string): RoleArea | undefined {
  return ROLE_AREAS.find((a) => pathname.startsWith(a.prefix))
}

export function hasAreaAccess(area: RoleArea, roles: readonly string[]): boolean {
  return roles.some((r) => (area.roles as readonly string[]).includes(r))
}

/** Yetkisi olmayan panele giren kullanıcının kendi paneli. */
export function homeForRoles(roles: readonly string[]): string {
  return roles.includes('student')
    ? '/student'
    : roles.includes('parent')
      ? '/parent'
      : roles.some((r) => ['owner', 'teacher'].includes(r))
        ? '/teacher'
        : '/erisim'
}

/** İkinci aşamanın kendisini çözen sayfalar: buraya yönlendirme döngü olurdu. */
const SECOND_FACTOR_PAGES = new Set(['/iki-asamali', '/yonetici-dogrulama'])

/**
 * Doğrulayıcı kurmuş (nextLevel aal2) ama oturumu aal1'de kalan hesap
 * ikinci aşamaya gönderilir (İnceleme raporu §6.1). Doğrulayıcısı
 * olmayan hesabı etkilemez: o hesapta nextLevel aal1'dir.
 */
/**
 * Kod sorulmaması tercihinin hangi panel için okunacağı: öğretmen paneli
 * (189) ya da yönetim paneli (192). İkisi ayrı tercih — yönetim bütün
 * alanların verisini taşır ve ayrıca kapatılmadıkça kod ister.
 */
export function secondFactorPreference(pathname: string): 'skip_admin_panel' | 'skip_teacher_panel' {
  return pathname === '/admin' || pathname.startsWith('/admin/') ? 'skip_admin_panel' : 'skip_teacher_panel'
}

/** Öğretmen paneli tercihi bu yolda geçerli mi (yönetim dışı mı)? */
export function canSkipSecondFactor(pathname: string): boolean {
  return secondFactorPreference(pathname) === 'skip_teacher_panel'
}

export function needsSecondFactor(
  pathname: string,
  aal: { currentLevel: string | null; nextLevel: string | null } | null
): boolean {
  if (!aal || SECOND_FACTOR_PAGES.has(pathname)) return false
  return aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2'
}
