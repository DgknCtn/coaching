import { Activity, Building2, History, Megaphone, Scale, ScrollText, Server, UsersRound,
  BookOpen,
  Newspaper,
  CalendarCheck,
  ClipboardCheck,
  CalendarDays,
  CalendarRange,
  ClipboardList,
  Settings,
  LifeBuoy,
  FileBarChart,
  LayoutDashboard,
  Library,
  ListChecks,
  NotebookPen,
  Repeat2,
  ShieldAlert,
  ShieldCheck,
  Waypoints,
  StickyNote,
  Users,
  Wallet,
  type LucideIcon,
  Tag,
  GraduationCap,
  LayoutList,
} from 'lucide-react'

import type { LinkTab } from '@/components/shared/link-tabs'

export type Role = 'teacher' | 'student' | 'parent'

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  /** Yalnızca tam eşleşmede aktif say (dashboard kökleri için). */
  exact?: boolean
  /** Satırın sağındaki tek kısayol ("+" Yeni öğrenci gibi). */
  action?: { href: string; label: string }
}

/**
 * Katlanabilir menü grubu.
 *
 * NEDEN AYRI TİP: bir grubun kendi `href`'i yok — tıklanınca bir yere
 * gitmez, açılır. `NavItem`'a isteğe bağlı `children` eklemek, her
 * tüketicinin "bu bir bağlantı mı yoksa grup mu" kontrolü yapmasını
 * gerektirirdi ve `href` alanı gruplarda anlamsız bir zorunluluk olarak
 * kalırdı.
 */
export interface NavGroup {
  /** Grup kimliği — açık/kapalı durumu bununla saklanır. */
  id: string
  label: string
  icon: LucideIcon
  items: NavItem[]
}

export type NavEntry = NavItem | NavGroup

/**
 * Menü BÖLÜMÜ — başlıklı, katlanmayan blok.
 *
 * Gruplar (NavGroup) öğe saklar; bölümler saklamaz, yalnız adlandırır.
 * "Yönetim" grubu deneyimi (aşağıda) gösterdi ki seyrek ekranları bir
 * açılır başlığın arkasına koymak onları kaybettiriyor. Başlık ise
 * hiçbir şeyi gizlemeden "bu öğeler aynı işe ait" der.
 */
export interface NavSection {
  id: string
  /** Başlıksız bölüm menünün en üstünde, günlük ekranlar için. */
  label?: string
  entries: NavEntry[]
}

/** Bölümlerdeki bütün bağlantılar, gruplar açılmış hâlde. */
export function flattenNav(entries: NavEntry[]): NavItem[] {
  return entries.flatMap((e) => (isNavGroup(e) ? e.items : [e]))
}

export function isNavGroup(entry: NavEntry): entry is NavGroup {
  return 'items' in entry
}

/**
 * Öğrenci ekranları — TEK KAYNAK.
 *
 * Aynı beş ekran menüde iki yerde görünüyor:
 *  1) Bir öğrenci açıkken, o öğrencinin altında (studentContextNav),
 *  2) Ana menüde "Öğrenci İşleri" grubunun altında
 *     (studentScreenLinks) — bağlantı öğrenci listesine gider, seçim
 *     yapılınca doğrudan istenen ekrana girilir.
 *
 * `slug` URL'de taşınan kimlik (?ekran=...), `path` öğrenci altındaki
 * gerçek yol. İkisi ayrı tutuluyor: "homework/new" gibi bir yol sorgu
 * değerinde okunaksız kalırdı.
 */
export const studentScreens = [
  // SIRA R7/03'ÜN HEDEF MENÜSÜNE GÖRE. Doküman menüyü öğretmenin
  // sorularına göre diziyor: "bu hafta nasıl gidiyor" → "ne vereceğim"
  // → "hangi kaynaktan" → "hangi konudayız" → "ne zaman görüşüyoruz".
  //
  // Haftalık Akış (R7/05): "öğrenci bu haftayı nasıl götürüyor?"
  // Ödev Planlama'dan AYRI bir ekran — biri yük yerleştirir, diğeri
  // yerleşen yükü yönetir.
  { slug: 'haftalik-akis', path: 'haftalik-akis', label: 'Haftalık Akış', icon: Waypoints },
  // R7/05 kabul #1: ekranın adı ve GÖREVİ ayrıştırıldı.
  //
  // Bu ekran haftayı hiç takip etmiyordu; kitap haritasından çalışma
  // seçip yayınlıyordu — yani "ne veriyorum?" sorusunu çözüyordu.
  // "Haftalık Plan" adı, yapmadığı işi yapıyormuş gibi gösteriyor ve
  // asıl haftalık takibin zaten var olduğu izlenimi veriyordu. Yol
  // (homework/new) DEĞİŞMEDİ: kayıtlı bağlantıları kırmanın bir
  // karşılığı yok, sorun adlandırmaydı.
  { slug: 'odev-planlama', path: 'homework/new', label: 'Ödev Planlama', icon: ListChecks },
  { slug: 'kaynak', path: 'goals', label: 'Kaynak Planı', icon: Library },
  // R7/03: "Müfredat Akışı" → "Akademik Akış". Ekran artık yalnız
  // müfredatı değil konu sırası + zaman + GERÇEK akademik ilerlemeyi
  // yönetiyor; eski ad yaptığı işin yalnız üçte birini söylüyordu.
  // Yol (curriculum) DEĞİŞMEDİ.
  { slug: 'mufredat', path: 'curriculum', label: 'Akademik Akış', icon: CalendarRange },
  // Ders & Görüşmeler (R7-04).
  { slug: 'gorusmeler', path: 'gorusmeler', label: 'Görüşmeler', icon: CalendarCheck },
  { slug: 'koruma', path: 'protection', label: 'Koruma Havuzu', icon: ShieldCheck },
  { slug: 'rapor', path: 'report', label: 'Rapor', icon: FileBarChart },
  // İz Revize 3.0: okul sınavı, sonucu ve kapsadığı konularda yapılan çalışma.
  { slug: 'sinavlar', path: 'sinavlar', label: 'Sınavlar', icon: ClipboardCheck },
  // Feature Showcase PRD 10.1 (Faz 2c): öğrencinin kronolojik geçmişi.
  { slug: 'zaman-tuneli', path: 'zaman-tuneli', label: 'Zaman Tüneli', icon: History },
  // Hata Defteri + Soru takibi (161): öğrencinin yanlışları, tekrarı ve netleri.
  { slug: 'hata-defteri', path: 'hata-defteri', label: 'Hata Defteri', icon: Repeat2 },
] as const

export type StudentScreen = (typeof studentScreens)[number]

/** ?ekran= değerini doğrular; tanınmayan değer için null döner. */
export function studentScreenBySlug(slug: string | undefined): StudentScreen | null {
  if (!slug) return null
  return studentScreens.find((s) => s.slug === slug) ?? null
}

/**
 * Ekranların öğrenci SEÇİLMEMİŞKEN görünen hâli — "Öğrenci İşleri"
 * grubunun içinde duruyor. Hedef öğrenci listesidir: liste sayfası
 * ?ekran= değerini okur ve satır bağlantılarını doğrudan o ekrana
 * yöneltir.
 */
export const studentScreenLinks: NavItem[] = studentScreens.map((s) => ({
  href: `/teacher/students?ekran=${s.slug}`,
  label: s.label,
  icon: s.icon,
}))

/**
 * KOÇ MENÜSÜ — bölümler (sol menü yeniden düzeni, 12.2026).
 *
 * Dokuz öğe başlıksız tek listedeydi ve "Öğrenci İşleri" açılınca on
 * dört satır birden ekleniyordu. Artık öğretmenin sorusuna göre dört
 * başlık var: bugün ne var / öğrenciler / kaynaklar / işletme. Destek ve
 * Ayarlar günlük ekranlarla yarışmasın diye menünün dibinde sabit
 * (teacherUtilityNav). ADRESLERİN HİÇBİRİ DEĞİŞMEDİ.
 *
 * Eski kararlar korunuyor:
 *  - Finans, Eğitim Dönemi, Destek açılır bir grubun ARKASINDA DEĞİL
 *    ("Yönetim" grubu onları görünmez kılmıştı); bölüm başlığı gizlemez.
 *  - Kitaplar ve Müfredat öğrenci ekranlarından ayrı: çalışma alanı
 *    seviyesi, bir kez kurulur, bütün öğrenciler için geçerlidir.
 *  - Menü role göre budanmıyor: Finans her öğretmene görünür, sayfa
 *    yalnız sahibe açık (066); Ayarlar tek girdi (072).
 */
export const teacherNavSections: NavSection[] = [
  {
    id: 'gunluk',
    entries: [
      { href: '/teacher', label: 'Dashboard', icon: LayoutDashboard, exact: true },
      // M1.0-02 §4: haftalık operasyon ekranı — "bugün kimle ne var?"
      { href: '/teacher/gorusmeler', label: 'Ders & Görüşmeler', icon: CalendarCheck },
      { href: '/teacher/tasks', label: 'Görevler', icon: ClipboardList },
    ],
  },
  {
    id: 'ogrenciler',
    label: 'Öğrenciler',
    entries: [
      {
        href: '/teacher/students',
        label: 'Öğrenciler',
        icon: Users,
        exact: true,
        action: { href: '/teacher/students/new', label: 'Yeni öğrenci' },
      },
      // Öğrenciye özel ekranların kısayolları: bağlantı öğrenci listesine
      // gider, seçilen öğrencide doğrudan o ekran açılır. Sık değil, bu
      // yüzden açılır grup (bulunduğun ekran içindeyse kendiliğinden açık).
      // Soru & Hata Takibi bütün öğrencilerin ortak görünümü; ayrı satırda
      // bölümü kalabalıklaştırıyordu, grubun başında duruyor.
      {
        id: 'ogrenci-ekranlari',
        label: 'Öğrenci ekranları',
        icon: LayoutList,
        items: [{ href: '/teacher/hata-defteri', label: 'Soru & Hata Takibi', icon: Repeat2 }, ...studentScreenLinks],
      },
    ],
  },
  {
    id: 'kaynaklar',
    label: 'Kaynaklar',
    entries: [
      { href: '/teacher/books', label: 'Kitaplar', icon: BookOpen },
      { href: '/teacher/curriculum', label: 'Müfredat', icon: CalendarRange },
    ],
  },
  {
    id: 'isletme',
    label: 'İşletme',
    entries: [
      { href: '/teacher/finans', label: 'Finans', icon: Wallet },
      { href: '/teacher/terms', label: 'Eğitim Dönemi', icon: CalendarDays },
    ],
  },
]

/** Menünün dibinde sabit duranlar: seyrek ama her zaman bulunmalı. */
export const teacherUtilityNav: NavItem[] = [
  { href: '/teacher/destek', label: 'Destek', icon: LifeBuoy },
  { href: '/teacher/ayarlar', label: 'Ayarlar', icon: Settings },
]

/** Düz liste — eski tüketiciler ve testler için (bütün koç bağlantıları). */
export const teacherNav: NavEntry[] = [...teacherNavSections.flatMap((s) => s.entries), ...teacherUtilityNav]

/**
 * Genel Bakış sayfasının İÇİNDEKİ sekmeler — artık üst şeritte (068).
 *
 * Bunlar `studentScreens` gibi ayrı rota DEĞİL: hepsi aynı sayfanın
 * (`/teacher/students/<id>`) farklı panelleri ve verileri o sayfanın tek
 * sorgu dalgasından geliyor. Bu yüzden yol yerine SORGU PARAMETRESİ ile
 * taşınıyorlar (`?sekme=kitaplar`).
 *
 * NEDEN URL'DE: eskiden components/ui/tabs ile client state'te
 * tutuluyorlardı — hangi sekmede olduğun paylaşılamıyor, yer imlenemiyor
 * ve geri tuşuyla gezilemiyordu. Bir ödevi konuşurken "Ödevler sekmesine
 * gel" demek, karşı tarafa tıklama tarifi vermek demekti.
 */
/*
 * R7/03 AD DEĞİŞİKLİKLERİ. Bu etiketler sayfa başlığı olarak da
 * basılıyor (page.tsx: `title={tab.label}`), bu yüzden şeritteki adla
 * aynı olmak zorundalar — yoksa "Öğretmen Hafızası"na tıklayan
 * kullanıcı "Akademik Not" başlıklı bir sayfa görürdü. Slug'lar
 * DEĞİŞMEDİ: kayıtlı `?sekme=` bağlantıları çalışmaya devam eder.
 */
export const studentOverviewTabs = [
  { slug: 'kitaplar', label: 'Kitaplar', icon: BookOpen },
  { slug: 'odevler', label: 'Yayınlanan Ödevler', icon: ClipboardList },
  // 'durum' BURADAN KALKTI (R7/03 + R7/05 §8): Durum Bildirimleri artık
  // Haftalık Akış'ın bir alt sekmesi. Bildirim haftanın ritmine bağlı
  // üretiliyor (079); bağlı olduğu şeyden ayrı bir sekmede durması
  // kavramı da koparıyordu. Eski `?sekme=durum` bağlantıları sayfada
  // yeni adrese YÖNLENDİRİLİYOR — kırılmıyorlar.
  { slug: 'veliler', label: 'Veliler', icon: Users },
  // Ad, alanın kime ait olduğunu söylemeli: burası öğrencinin notu
  // değil, öğretmenin kendine tuttuğu kayıt.
  { slug: 'not', label: 'Öğretmen Hafızası', icon: StickyNote },
] as const

export type StudentOverviewTab = (typeof studentOverviewTabs)[number]

/** `?sekme=` değerini doğrular; tanınmayan değer için null (= özet). */
export function studentOverviewTabBySlug(
  slug: string | undefined
): StudentOverviewTab | null {
  if (!slug) return null
  return studentOverviewTabs.find((t) => t.slug === slug) ?? null
}

/**
 * Öğrenci çalışma masasının SEKMELERİ (067, R7/03 ile yeniden gruplandı).
 *
 * Bu ekranlar öğrenciye özeldir — hepsi URL'de bir öğrenci id'si taşır. Bu
 * yüzden sabit bir dizi değil, id alan bir ÜRETİCİ. Üstteki sekme
 * şeridinde render ediliyor (student-tabs.tsx); sol menüde yalnız
 * "Genel Bakış"a dönüş yolu var (studentOverviewNav).
 *
 * ============================================================
 * NEDEN DÜZ LİSTE DEĞİL — R7 / Site Testi 03
 * ============================================================
 * Şerit on üç bağlantıyı aynı seviyede gösteriyordu ve bazıları farklı
 * adlarla AYNI veri ailesine hizmet ediyordu: Kitaplar ile Kaynak Planı
 * aynı kaynak setinin iki derinliği, Ödevler ile Ödev Planlama aynı
 * ödev sürecinin iki parçası. Öğretmen "ödev vereceğim" derken hangi
 * sekmeye gideceğini düşünmek zorundaydı.
 *
 * Artık aile başlığı tıklanabilir: "Kaynaklar" doğrudan Kitaplar'ı açar,
 * yanındaki ok alt görünümü verir. Doküman bunu açıkça şart koşuyor —
 * "İki büyük karttan oluşan zorunlu bir ara açılış ekranı
 * yapılmamalıdır." Bu yüzden grup başlığının kendi `href`'i var; tıklama
 * bir seçim ekranına değil, işin yapıldığı yere gider.
 *
 * "Diğer" bunun istisnası: kendi hedefi YOK, çünkü altındaki üç ekranın
 * hiçbiri "varsayılan" değil — seyrek kullanılan yönetim alanları.
 *
 * ROTALARIN HİÇBİRİ DEĞİŞMEDİ. Doküman: "mevcut ekranların veri ve
 * işlevleri silinmez; öncelik, rota ve menü hiyerarşisini düzeltmektir."
 * Kayıtlı bağlantılar ve tarayıcı geçmişi çalışmaya devam eder.
 */
export function studentTabs(studentId: string): LinkTab[] {
  const base = `/teacher/students/${studentId}`
  const screen = (path: string) => `${base}/${path}`
  const panel = (slug: string) => `${base}?sekme=${slug}`

  return [
    { key: 'genel', label: 'Genel Bakış', href: base },
    { key: 'haftalik-akis', label: 'Haftalık Akış', href: screen('haftalik-akis') },
    // M1.0-03: ders kaynakların başlığı değil, ana akademik alan — kaynağı
    // olmayan ders de görev ve süre hedefi taşır.
    { key: 'dersler', label: 'Dersler', href: screen('dersler') },
    {
      key: 'odevler',
      label: 'Ödevler',
      href: panel('odevler'),
      items: [
        { key: 'yayinlanan-odevler', label: 'Yayınlanan Ödevler', href: panel('odevler') },
        { key: 'odev-planlama', label: 'Ödev Planlama', href: screen('homework/new') },
        { key: 'hata-defteri', label: 'Hata Defteri', href: screen('hata-defteri') },
      ],
    },
    {
      key: 'kaynaklar',
      label: 'Kaynaklar',
      href: panel('kitaplar'),
      items: [
        { key: 'kitaplar', label: 'Kitaplar', href: panel('kitaplar') },
        { key: 'kaynak-plani', label: 'Kaynak Planı', href: screen('goals') },
      ],
    },
    { key: 'akademik-akis', label: 'Akademik Akış', href: screen('curriculum') },
    { key: 'gorusmeler', label: 'Görüşmeler', href: screen('gorusmeler') },
    { key: 'koruma', label: 'Koruma Havuzu', href: screen('protection') },
    { key: 'sinavlar', label: 'Sınavlar', href: screen('sinavlar') },
    { key: 'rapor', label: 'Rapor', href: screen('report') },
    {
      key: 'diger',
      label: 'Diğer',
      items: [
        { key: 'zaman-tuneli', label: 'Zaman Tüneli', href: screen('zaman-tuneli') },
        { key: 'veliler', label: 'Veliler', href: panel('veliler') },
        // R7/03: "Akademik Not" → "Öğretmen Hafızası". Ad, alanın kime
        // ait olduğunu söylemeliydi: burası öğrencinin notu değil,
        // öğretmenin kendine tuttuğu kayıt.
        { key: 'ogretmen-hafizasi', label: 'Öğretmen Hafızası', href: panel('not') },
        { key: 'ogrenci-ayarlari', label: 'Öğrenci Ayarları', href: screen('edit') },
      ],
    },
  ]
}

/**
 * Bu adres ÖĞRENCİ ÇALIŞMA MASASI mı?
 *
 * R7/02'nin "SİL" maddesi için: *"Global üst şerit — LGS / YKS / Sınırsız
 * alanını ayrı bar olarak kaldır. Gerekli rozetleri öğrenci başlığı
 * hizasında kompakt göster."* Üst bar bu rotalarda kendini çizmiyor;
 * rozetler öğrenci başlığının yanına geçiyor.
 *
 * `/teacher/students` (liste) ve `/teacher/students/new` DAHİL DEĞİL:
 * ikisinin de öğrenci başlığı yoktur, rozetleri koyacak bir hiza da.
 * Bu yüzden kural "bir alt segment var ve o 'new' değil" biçiminde.
 */
export function isStudentWorkbenchPath(pathname: string): boolean {
  const m = pathname.match(/^\/teacher\/students\/([^/]+)/)
  return m !== null && m[1] !== 'new'
}

/**
 * Adres çubuğundaki konumdan aktif ÜST sekmeyi bulur.
 *
 * Saf fonksiyon ve burada duruyor ki test edilebilsin: kural iki farklı
 * mantık içeriyor ve ikisi de sessizce bozulabilir.
 *
 *  1) Genel Bakış rotasındayken sekmeyi belirleyen şey YOL DEĞİL sorgu
 *     parametresi — beş panelin de yolu aynı.
 *  2) Alt rotalarda sorgu hiç rol oynamaz ve EN UZUN eşleşen yol
 *     kazanır. "Genel Bakış" her alt rotanın öneki olduğu için basit bir
 *     startsWith'te hep aktif çıkardı.
 *
 * Bir grubun ALTINDAKİ bağlantı eşleşirse grubun kendi anahtarı döner:
 * Ödev Planlama'dayken şeritte "Ödevler" işaretli olmalı.
 */
export function activeStudentTab(
  tabs: LinkTab[],
  pathname: string,
  sekme: string | null,
  base: string
): string {
  if (pathname === base) {
    const target = sekme ? `${base}?sekme=${sekme}` : base
    for (const tab of tabs) {
      if (tab.href === target) return tab.key
      if (tab.items?.some((i) => i.href === target)) return tab.key
    }
    // Tanınmayan bir ?sekme= değeri: sayfa özeti gösteriyor, şerit de
    // Genel Bakış'ı işaretlemeli — hiçbiri işaretli olmayan bir şerit
    // "buraya nasıl geldim" sorusunu doğurur.
    return 'genel'
  }

  let bestKey = ''
  let bestLength = 0
  const consider = (href: string | undefined, key: string) => {
    // Sorgulu hedefler yalnız Genel Bakış rotasında anlamlı; base'in
    // kendisi de her alt rotanın öneki olduğu için burada elenir.
    if (!href || href.includes('?') || href === base) return
    if (pathname !== href && !pathname.startsWith(`${href}/`)) return
    if (href.length <= bestLength) return
    bestLength = href.length
    bestKey = key
  }
  for (const tab of tabs) {
    consider(tab.href, tab.key)
    for (const item of tab.items ?? []) consider(item.href, tab.key)
  }
  return bestKey
}

/**
 * Sol menüdeki öğrenci bloğu — TEK bağlantı.
 *
 * Beş ekran yukarıdaki sekme şeridine taşındıktan sonra sidebar'ın işi
 * yalnız çalışma masasının köküne dönüş yolu bırakmak. Ayrı bir fonksiyon
 * olarak duruyor ki sidebar `studentContextNav(...)[0]` gibi sıraya bağımlı
 * bir dilim almasın: sekme sırası değiştiğinde menü sessizce bozulurdu.
 */
export function studentOverviewNav(studentId: string): NavItem[] {
  return [
    {
      href: `/teacher/students/${studentId}`,
      label: 'Genel Bakış',
      icon: LayoutDashboard,
      exact: true,
    },
  ]
}

/**
 * Platform yönetimi sekmeleri.
 *
 * BURADA, app/admin/layout.tsx'te DEĞİL (067): dizi orada satır içinde
 * duruyordu, yani menü tanımının tek kaynak olması kuralının dışında
 * kalan tek yerdi. Rol menüleriyle aynı tipi kullanır ki sekme şeridi
 * aktif olanı `exact` kuralına göre işaretleyebilsin — /admin her
 * yönetim adresinin öneki olduğundan onsuz hep aktif görünürdü.
 */
/**
 * YÖNETİM MENÜSÜ — beş bölüm (Genel Bakış + dört aile).
 *
 * On iki sayfa tek bir yatay şeritte duruyordu: dar ekranda kayıyor,
 * hangi sayfanın neyle ilgili olduğu okunmuyordu. Gruplar, yöneticinin
 * aklındaki soruya göre: müşteri kim ve ne yapıyor / para / destek /
 * platformun kendisi. Sayfa adresleri DEĞİŞMEDİ.
 */
export interface AdminNavLink extends NavItem {
  /** Açılır menüde etiketin altındaki tek satır. */
  description: string
}

export interface AdminNavSection {
  id: string
  label: string
  icon: LucideIcon
  items: AdminNavLink[]
}

export const adminNavSections: AdminNavSection[] = [
  {
    id: 'genel',
    label: 'Genel Bakış',
    icon: LayoutDashboard,
    items: [
      { href: '/admin', label: 'Genel Bakış', icon: LayoutDashboard, exact: true, description: 'Platformun bugünkü özeti' },
    ],
  },
  {
    id: 'musteri',
    label: 'Müşteriler',
    icon: Building2,
    items: [
      { href: '/admin/musteriler', label: 'Müşteriler', icon: Building2, description: 'Çalışma alanları, plan ve lisans' },
      { href: '/admin/kullanicilar', label: 'Kullanıcılar', icon: UsersRound, description: 'Hesaplar, roller ve son giriş' },
      { href: '/admin/kullanim', label: 'Kullanım', icon: Activity, description: 'Aktivasyon ve özellik kullanımı' },
      { href: '/admin/pazarlama', label: 'Pazarlama', icon: Megaphone, description: 'Özellik sayfası, CTA ve kayıt kaynakları' },
    ],
  },
  {
    id: 'gelir',
    label: 'Gelir',
    icon: Wallet,
    items: [
      { href: '/admin/gelir', label: 'Gelir', icon: Wallet, description: 'Siparişler, lisanslar, aylık gelir' },
      { href: '/admin/partnerler', label: 'Partnerler', icon: Users, description: 'Yönlendirmeler ve komisyonlar' },
      { href: '/admin/fiyatlar', label: 'Fiyatlar', icon: Tag, description: 'Taban fiyat, süre ve adet indirimleri' },
    ],
  },
  {
    id: 'destek',
    label: 'Destek',
    icon: LifeBuoy,
    items: [
      { href: '/admin/talepler', label: 'Destek Talepleri', icon: LifeBuoy, description: 'Açık talepler ve yanıtlar' },
      { href: '/admin/kutuphane', label: 'Kütüphane', icon: Library, description: 'Ortak kitap havuzu ve öneriler' },
    ],
  },
  {
    // İÇERİK AYRI BİR BÖLÜM: blog mevcut dört ailenin (müşteri / gelir /
    // destek / platform) hiçbirine ait değil. "Platform"un altına
    // konsaydı sağlık, güvenlik ve KVKK sayfalarının yanında bir
    // pazarlama aracı durur, bölümün anlamı bulanıklaşırdı.
    id: 'icerik',
    label: 'İçerik',
    icon: Newspaper,
    items: [
      { href: '/admin/blog', label: 'Blog', icon: Newspaper, description: 'Yazılar, kategoriler ve yayın durumu' },
    ],
  },
  {
    // MÜFREDAT AYRI BİR BÖLÜM: resmî katalog bir pazarlama içeriği değil;
    // kitap eşlemesi ve sınav sonuçları onun üzerinden okunur. Tek sayfa
    // olduğu için başlıkta doğrudan bağlantı (açılır menü yok).
    id: 'mufredat',
    label: 'Müfredat',
    icon: GraduationCap,
    items: [
      { href: '/admin/mufredat', label: 'Müfredat', icon: GraduationCap, description: 'Resmî TYMM temaları ve öğrenme çıktıları' },
    ],
  },
  {
    id: 'platform',
    label: 'Platform',
    icon: Server,
    items: [
      { href: '/admin/guvenlik', label: 'Güvenlik', icon: ShieldAlert, description: 'Giriş olayları ve şüpheli hareket' },
      { href: '/admin/sistem', label: 'Sistem', icon: Server, description: 'Sağlık, veritabanı, zamanlanmış işler' },
      { href: '/admin/uyum', label: 'Uyum', icon: Scale, description: 'KVKK, saklama ve silme talepleri' },
      { href: '/admin/kayit', label: 'Yönetim Kaydı', icon: ScrollText, description: 'Yönetici işlemlerinin izi' },
    ],
  },
]

/** Düz liste — aktif sayfa eşlemesi ve eski tüketiciler için. */
export const adminNav: AdminNavLink[] = adminNavSections.flatMap((s) => s.items)

/** Yol hangi bölümün hangi sayfası? (`/admin/calisma-alanlari/...` → Müşteriler) */
export function activeAdminLink(pathname: string): { section: AdminNavSection; link: AdminNavLink } | null {
  for (const section of adminNavSections) {
    for (const link of section.items) {
      if (link.exact ? pathname === link.href : pathname === link.href || pathname.startsWith(`${link.href}/`)) {
        return { section, link }
      }
    }
  }
  if (pathname.startsWith('/admin/calisma-alanlari')) {
    const section = adminNavSections.find((s) => s.id === 'musteri')!
    return { section, link: section.items[0] }
  }
  return null
}

export const studentNav: NavItem[] = [
  { href: '/student', label: 'Ödevlerim', icon: ClipboardList, exact: true },
  // HAFTAM (R7-06.03) — öğrencinin haftalık çalışma alanı.
  //
  // NEDEN AYRI BİR EKRAN: öğrenci menüsündeki "Akışım" haftalık akış
  // DEĞİLDİ, akademik/konu takvimiydi. Öğrencinin aktif haftayı, resmi
  // son teslimi, günlük dağılımı ve kendi planını yönetebileceği bir
  // yer hiç yoktu — öğretmen tarafında Haftalık Akış ekranı vardı,
  // öğrenci tarafında karşılığı boştu.
  //
  // İKON ÖĞRETMEN TARAFIYLA AYNI (`Waypoints`): aynı kavramın iki
  // tarafı. Ayrı ikon, iki farklı şey olduğunu ima ederdi.
  { href: '/student/haftam', label: 'Haftam', icon: Waypoints },
  // R8: öğrenci artık kendi akademik planını da görebiliyor. Kitap haritası
  // menüye alınmadı — kitaba ödev kartından girilir, bağlam orada.
  //
  // R7-06.03: ad "Akışım" → "Akademik Akışım". Belge: *"Akademik Akış
  // ile Haftalık Akış iki ayrı kavram olarak görünür."* Tek başına
  // "Akışım", yanına Haftam eklendiğinde hangi akış olduğunu
  // söylemiyordu. Öğretmen tarafında aynı ekran çoktan "Akademik Akış"
  // adını taşıyor (R7/03); iki taraf artık aynı dili konuşuyor.
  // YOL DEĞİŞMEDİ — kayıtlı bağlantılar çalışmaya devam eder.
  { href: '/student/curriculum', label: 'Akademik Akışım', icon: CalendarRange },
  { href: '/student/review', label: 'Tekrar', icon: ShieldCheck },
  // HATA DEFTERİ + SORU TAKİBİ (161) — EK maddeler. Yukarıdaki "Tekrar"
  // KONU tekrarıdır (Koruma Havuzu) ve aynen kalır; "Hata Defterim"
  // yanlış yapılan SORULARIN aralıklı tekrarıdır.
  { href: '/student/hata-defteri', label: 'Hata Defterim', icon: Repeat2 },
  { href: '/student/soru', label: 'Soru Takibim', icon: NotebookPen },
]

// Veli panelinde tek ekran var; gezinme listesi bilinçli olarak boş.
export const parentNav: NavItem[] = []

/**
 * Rol -> nav eşlemesi. AppSidebar bunu KENDİSİ çözer; nav dizisi Server
 * Component'ten prop olarak geçirilemez, çünkü `icon` bir bileşen
 * fonksiyonudur ve fonksiyonlar RSC sınırından geçemez.
 */
export const navByRole: Record<Role, NavEntry[]> = {
  teacher: teacherNav,
  student: studentNav,
  parent: parentNav,
}

/** Sol menünün bölümleri ve dipteki sabit bağlantılar, role göre. */
export const navSectionsByRole: Record<Role, { sections: NavSection[]; utility: NavItem[] }> = {
  teacher: { sections: teacherNavSections, utility: teacherUtilityNav },
  student: { sections: [{ id: 'ana', entries: studentNav }], utility: [] },
  parent: { sections: [{ id: 'ana', entries: parentNav }], utility: [] },
}
