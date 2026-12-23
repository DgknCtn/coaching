'use client'

import Link from 'next/link'
import { isNavActive } from '@/components/nav-config'
import { usePathname } from 'next/navigation'
import {
  CalendarDays,
  ChevronDown,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from 'react'
// Mobil başlıktaki tema düğmesi burada KALIYOR: üst bardaki düğme dar
// ekranda gizli (rozetlerle birlikte sığmıyor). Telefonda sağ üst köşe
// yine bu başlık.
import { ThemeToggle } from '@/components/shared/theme-toggle'
import { BrandMark } from '@/components/shared/brand-mark'
import { cn } from '@/lib/utils'
import { logoutAction } from '@/app/(auth)/actions'
import {
  isNavGroup,
  navSectionsByRole,
  studentOverviewNav,
  type NavEntry,
  type NavGroup,
  type NavItem,
  type Role,
} from '@/components/nav-config'
import { WorkspaceSwitcher, type WorkspaceOption } from '@/components/shared/workspace-switcher'
import { SidebarStudentSwitch, type SwitcherStudent } from '@/components/shared/sidebar-student-switch'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { SIDEBAR_COOKIE } from '@/lib/sidebar-cookie'

interface Panel {
  label: string
  items: string[]
}

interface AppSidebarProps {
  /** Sidebar başlığında görünen ad (workspace veya kullanıcı adı). */
  title: string
  /**
   * Nav listesi bu roldan türetilir. Dizinin kendisi prop olarak alınamaz:
   * NavItem.icon bir bileşen fonksiyonu ve Server Component -> Client
   * Component sınırından fonksiyon geçirilemez.
   */
  role: Role
  /** Rol etiketi — alt kullanıcı satırında gösterilir. */
  roleLabel: string
  userName: string
  /** Nav altındaki bilgi kutusu (aktif dönem, takip edilen öğrenciler vb.). */
  panel?: Panel
  /**
   * Öğretmenin öğrencileri: öğrenci sayfasındayken menünün üstünde hızlı
   * geçiş listesi (Revize 3.0.2 G4).
   */
  students?: SwitcherStudent[]
  /**
   * Kullanıcının üye olduğu çalışma alanları (Faz 3). İkiden azsa seçici
   * hiç çizilmez — seçenek sunmayan bir seçici, olmayan bir karar varmış
   * gibi gösterir.
   */
  workspaces?: WorkspaceOption[]
  activeWorkspaceId?: string
  /**
   * Masaüstü rail'in başlangıç durumu. Layout tarafında cookie'den okunur
   * (lib/sidebar-prefs.ts) — böylece ilk boyada genişten dara zıplama olmaz.
   */
  defaultCollapsed?: boolean
  /**
   * Platform yöneticisi mi (060). Doğruysa menüye "Yönetim" bağlantısı
   * eklenir.
   *
   * BU BİR YETKİ KONTROLÜ DEĞİL, yalnız keşfedilebilirlik: asıl savunma
   * /admin layout'unda ve her admin RPC'sinin içinde. Bu bayrak elle
   * true yapılsa bile hiçbir veri görünmez.
   */
  isPlatformAdmin?: boolean
}

export function AppSidebar({
  title,
  role,
  roleLabel,
  userName,
  panel,
  students,
  workspaces,
  activeWorkspaceId,
  defaultCollapsed = false,
  isPlatformAdmin = false,
}: AppSidebarProps) {
  const { sections, utility } = navSectionsByRole[role]
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(defaultCollapsed)

  // Menü gruplarının açık/kapalı durumu.
  //
  // Boş başlıyor ve `undefined` "kullanıcı bu grubu hiç açıp
  // kapamamış" demek — o durumda grup, içinde aktif bir sayfa varsa
  // açık gösterilir. Kullanıcı bir kez dokunduğunda tercihi kazanır.
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({})

  const setGroupOpen = useCallback((id: string, open: boolean) => {
    setOpenGroups((prev) => (prev[id] === open ? prev : { ...prev, [id]: open }))
  }, [])
  const [isPending, startTransition] = useTransition()
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const drawerRef = useRef<HTMLElement>(null)

  // Öğrenci bağlamı (Genel Bakış'a dönüş satırı). Layout bir server
  // component olduğu için pathname'i okuyamaz; türetme burada yapılır.
  //
  // ÖĞRENCİ GEÇİŞİ (Revize 3.0.2 G4): markanın altındaki büyük kart 08.12'de
  // kalabalık yaptığı için kalktı; yerine menünün üstünde tek
  // satır (sidebar-student-switch.tsx). Ctrl/Cmd+K de çalışır.
  const activeStudentId = pathname.match(/^\/teacher\/students\/([0-9a-fA-F-]{36})/)?.[1]

  function isActive(item: NavItem) {
    return isNavActive(item, pathname)
  }

  const handleLogout = useCallback(() => {
    startTransition(async () => {
      await logoutAction()
    })
  }, [])

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev
      // Bir sonraki isteğin sunucuda doğru genişlikle render edilmesi için.
      document.cookie = `${SIDEBAR_COOKIE}=${next ? '1' : '0'}; path=/; max-age=31536000; SameSite=Lax`
      return next
    })
  }

  // Mobil menü açıkken Escape ile kapat, arka planı kilitle ve odağı yönet.
  useEffect(() => {
    if (!mobileOpen) return

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    document.addEventListener('keydown', onKey)

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    // Çekmece açılınca odak içeri taşınır; kapanınca (cleanup) hamburger'a döner.
    drawerRef.current?.querySelector<HTMLElement>('a, button')?.focus()

    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
      // Kural burada ref'i efekt içinde bir değişkene kopyalamayı öneriyor.
      // Kasıtlı olarak yapılmıyor: hamburger düğmesi çekmece açıkken de
      // BAĞLI KALIR, yani temizlik anında okunan .current zaten aynı
      // düğmedir. Kopyalamak, düğme yeniden bağlanırsa ESKİ düğmeye odak
      // vermeye çalışmak demek olurdu — canlı değeri okumak daha doğru.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      menuButtonRef.current?.focus()
    }
  }, [mobileOpen])

  /**
   * Rail içeriği. `compact` yalnız masaüstü daraltılmış rail için true olur;
   * mobil çekmece her zaman tam etiketli render edilir.
   */
  function inner(compact: boolean, collapseButton?: ReactNode) {
    // DARALT MARKANIN YANINDA (masaüstü). Dipteydi ve menünün en değerli
    // dikey alanından bir satır yiyordu; dar rail'de logonun altına iner.
    const brand = (
      <div className={cn('mb-4 flex items-center gap-2.5', compact ? 'flex-col px-3' : 'pr-3 pl-5')}>
        <BrandMark size={32} />
        {!compact && (
          <p className="min-w-0 flex-1 truncate text-base font-semibold tracking-tight text-sidebar-foreground">
            {title}
          </p>
        )}
        {collapseButton}
      </div>
    )


    // Çalışma alanı seçici markanın hemen altında: hangi kurumun verisine
    // bakıldığı, ekrandaki her sayının bağlamı. Bileşen tek alanda kendini
    // hiç çizmez.
    const workspacePicker = workspaces && activeWorkspaceId && (
      <div className={cn('mb-4', compact ? 'px-2' : 'px-3')}>
        <WorkspaceSwitcher
          workspaces={workspaces}
          activeId={activeWorkspaceId}
          currentPanel={role === 'student' || role === 'parent' ? role : 'teacher'}
          compact={compact}
        />
      </div>
    )

    // Tek bir nav bloğu. İki yerde kullanılıyor (ana menü ve öğrenci
    // bağlamı), bu yüzden link görünümü tek yerde tanımlı.
    //
    // AKTİF SAYFA: silik bir arka plan yetmiyordu — koyu menüde bütün
    // satırlar birbirine benziyordu. Artık soldaki turuncu çizgi ve
    // turuncu ikon "buradasın" der; renk tek başına taşımasın diye
    // yazı da kalınlaşır.
    function navLink(item: NavItem, nested = false) {
      const active = isActive(item)
      const actionActive = item.action ? pathname === item.action.href : false
      return (
        <div key={item.href} className="group/row relative flex items-center">
          <Link
            href={item.href}
            // PREFETCH KAPALI — ölçülerek eklendi (R8 · APP-01).
            //
            // Next.js görünür her linki önceden çeker. Bu ekranların
            // TAMAMI `force-dynamic`, yani bir prefetch "önbellekten
            // getir" değil, sunucuda TAM BİR SAYFA RENDER'I demek: o
            // sayfanın 7-18 Supabase sorgusu, kullanıcı linke hiç
            // tıklamasa bile çalışıyor. Dış denetimin "3-4 test
            // kullanıcısıyla 24 saatte 8.102 istek" bulgusunun ana
            // kalemlerinden biri buydu. Tıklanan sayfa yine normal yüklenir.
            prefetch={false}
            aria-current={active ? 'page' : undefined}
            aria-label={compact ? item.label : undefined}
            title={compact ? item.label : undefined}
            onClick={() => setMobileOpen(false)}
            className={cn(
              // py-2.5 md:py-2 — mobil çekmecede dokunma hedefini büyütür.
              'relative flex flex-1 items-center gap-3 rounded-lg py-2.5 text-sm transition-colors md:py-[7px]',
              compact ? 'justify-center px-0' : nested ? 'px-3 text-[13px]' : 'px-3',
              item.action && !compact && 'pr-10',
              active
                ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground before:absolute before:inset-y-1.5 before:-left-3 before:w-[3px] before:rounded-r-full before:bg-sidebar-primary'
                : 'text-sidebar-foreground/65 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
            )}
          >
            <item.icon className={cn('size-4 shrink-0', active ? 'text-sidebar-primary' : 'opacity-80')} />
            {!compact && <span className="truncate">{item.label}</span>}
          </Link>
          {item.action && !compact && (
            <Link
              href={item.action.href}
              prefetch={false}
              aria-label={item.action.label}
              title={item.action.label}
              aria-current={actionActive ? 'page' : undefined}
              onClick={() => setMobileOpen(false)}
              className={cn(
                'absolute right-1.5 flex size-7 items-center justify-center rounded-md transition-colors',
                actionActive
                  ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                  : 'text-sidebar-foreground/65 hover:bg-sidebar-border hover:text-sidebar-foreground'
              )}
            >
              <Plus className="size-4" aria-hidden />
            </Link>
          )}
        </div>
      )
    }

    // KATLANABİLİR GRUP — <details> ile (klavye, ekran okuyucu ve
    // JavaScript kapalıyken çalışma yerleşik).
    //
    // DAR RAIL'DE GRUP ÇİZİLMEZ: ikonlardan oluşan on satırlık bir sütun
    // menüyü boğuyordu. Gruptaki kısayolların hepsi öğrenci listesine
    // gider; dar rail'de "Öğrenciler" ikonu aynı yere götürür.
    function navGroupBlock(group: NavGroup) {
      if (compact) return null
      const hasActiveChild = group.items.some((i) => isActive(i))

      return (
        <details
          key={group.id}
          // Grubun içindeki bir sayfa açıkken grup da açık başlar:
          // kullanıcı bulunduğu yeri menüde göremezse kaybolur.
          open={openGroups[group.id] ?? hasActiveChild}
          onToggle={(e) => setGroupOpen(group.id, e.currentTarget.open)}
          className="group/nav"
        >
          <summary
            className={cn(
              'flex cursor-pointer list-none items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors md:py-[7px]',
              'marker:hidden [&::-webkit-details-marker]:hidden',
              hasActiveChild
                ? 'font-medium text-sidebar-foreground'
                : 'text-sidebar-foreground/65 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
            )}
          >
            <group.icon className="size-4 shrink-0 opacity-80" />
            <span className="min-w-0 flex-1 truncate">{group.label}</span>
            <ChevronDown aria-hidden className="size-3.5 shrink-0 transition-transform group-open/nav:rotate-180" />
          </summary>
          {/* Alt öğeler dikey bir kılavuz çizgisine asılı: hangi başlığa
              ait oldukları girinti saymadan okunur. */}
          <div className="mt-0.5 ml-[21px] flex flex-col gap-0.5 border-l border-sidebar-border pl-2">
            {group.items.map((item) => navLink(item, true))}
          </div>
        </details>
      )
    }

    function navBlock(navItems: NavEntry[], label: string, heading?: string) {
      if (navItems.length === 0) return null
      return (
        <nav aria-label={label} className="flex flex-col gap-0.5 px-3">
          {heading &&
            (compact ? (
              // Dar rail'de başlık yerine ince bir ayraç: grupların sınırı yine görünür.
              <div aria-hidden className="mx-2 my-2 border-t border-sidebar-border" />
            ) : (
              <p className="px-3 pt-4 pb-1.5 text-xs font-semibold tracking-wider text-sidebar-foreground/65 uppercase">
                {heading}
              </p>
            ))}
          {navItems.map((entry) => (isNavGroup(entry) ? navGroupBlock(entry) : navLink(entry)))}
        </nav>
      )
    }

    const nav = sections.map((section) => (
      <div key={section.id}>{navBlock(section.entries, section.label ?? 'Ana menü', section.label)}</div>
    ))

    // YÖNETİM BAĞLANTISI — yalnız keşfedilebilirlik için. Bir YETKİ
    // KAPISI DEĞİL: asıl kontrol /admin layout'unda ve her admin
    // RPC'sinin içinde (060). Bayrak istemcide değiştirilse bile hiçbir
    // veri görünmez.
    const bottomNav = [...utility, ...(isPlatformAdmin ? [{ href: '/admin', label: 'Yönetim', icon: ShieldCheck }] : [])]
    const utilityBlock = bottomNav.length > 0 && (
      <div className="border-t border-sidebar-border pt-2 pb-1">{navBlock(bottomNav, 'Destek ve ayarlar')}</div>
    )

    // Öğrenci bağlamı: yalnız çalışma masasının köküne dönüş yolu (067).
    // Öğrencinin ekranlarını içerik alanının üstündeki sekme şeridi
    // gösteriyor (student-tabs.tsx); ikisini birden çizmek aynı bağlantıyı
    // iki kez göstermek olurdu.
    // MENÜNÜN ÜSTÜNDE, KAYAN BLOĞUN DIŞINDA: bölümlerin altındayken
    // ekranın aşağısında kalıyor, menü kaydırılınca kayboluyordu. Ders
    // arasında öğrenci değiştirmek en sık iş; marka ve alan seçicinin
    // hemen altında, her zaman görünür.
    const studentNavBlock =
      role === 'teacher' &&
      activeStudentId &&
      (compact || !students?.some((s) => s.id === activeStudentId) ? (
        <div className="mb-2">{navBlock(studentOverviewNav(activeStudentId), 'Öğrenci menüsü')}</div>
      ) : (
        <nav aria-label="Öğrenci menüsü" className="mb-3 px-3">
          <SidebarStudentSwitch students={students!} activeStudentId={activeStudentId} onNavigate={() => setMobileOpen(false)} />
        </nav>
      ))

    // Aktif dönem: menünün ortasında yüzen iki satır yazı yerine dipte
    // küçük bir kart — her sayının hangi döneme ait olduğunu söyler.
    const panelBlock = !compact && panel && panel.items.length > 0 && (
      <div
        className="mx-3 mb-2 flex items-center gap-2 rounded-lg border border-sidebar-border px-3 py-1.5 text-xs"
        title={`${panel.label}: ${panel.items.join(', ')}`}
      >
        <CalendarDays className="size-3.5 shrink-0 text-sidebar-primary" aria-hidden />
        <span className="shrink-0 text-sidebar-foreground/65">{panel.label}</span>
        <span className="min-w-0 truncate font-medium text-sidebar-foreground/90">{panel.items.join(', ')}</span>
      </div>
    )

    // KULLANICI SATIRI. Çıkış düğmesi satırın sağında, Daralt'tan bir
    // satır uzakta: ikisi art arda aynı görünümde durduğunda menüyü
    // daraltmak isteyen kullanıcı oturumu kapatıyordu.
    const footer = (
      <div className={cn('border-t border-sidebar-border px-3 pt-3', compact && 'flex flex-col items-center gap-1')}>
        <div className={cn('flex items-center gap-3', compact ? 'justify-center' : 'rounded-lg px-2 py-1.5')}>
          <div
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sidebar-primary/15 text-xs font-semibold text-sidebar-primary"
            title={compact ? `${userName} · ${roleLabel}` : undefined}
          >
            {userName.charAt(0).toLocaleUpperCase('tr')}
          </div>
          {!compact && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-sidebar-foreground">{userName}</p>
              <p className="text-xs text-sidebar-foreground/65">{roleLabel}</p>
            </div>
          )}
          {!compact && (
            <button
              type="button"
              onClick={handleLogout}
              disabled={isPending}
              aria-label="Çıkış yap"
              title="Çıkış yap"
              className="flex size-8 shrink-0 items-center justify-center rounded-md text-sidebar-foreground/65 transition-colors hover:bg-destructive/15 hover:text-destructive disabled:opacity-40"
            >
              <LogOut className="size-4" />
            </button>
          )}
        </div>
        {compact && (
          <button
            type="button"
            onClick={handleLogout}
            disabled={isPending}
            aria-label="Çıkış yap"
            title="Çıkış yap"
            className="flex size-8 items-center justify-center rounded-md text-sidebar-foreground/65 transition-colors hover:bg-destructive/15 hover:text-destructive disabled:opacity-40"
          >
            <LogOut className="size-4" />
          </button>
        )}
      </div>
    )

    return (
      <>
        {brand}
        {workspacePicker}
        {studentNavBlock}

        {/* GEZİNME KENDİ İÇİNDE KAYAR.
            Kenar çubuğu `h-screen` ama hiçbir yerinde taşma kuralı yoktu.
            "Öğrenci İşleri" grubu açılınca sekiz satır birden eklenip
            içerik ekran boyunu aşıyor, flex çocukları sıkışıyor ve
            footer ile "Daralt" düğmesi görünürden taşıyordu — menü
            "aşağı kayıyor" denen şey buydu.

            Marka, alan seçici ve footer sabit kalır; yalnız orta blok
            kayar. min-h-0 zorunlu: onsuz flex çocuğu içeriğinden küçülemez
            ve overflow hiç devreye girmez.

            thin-scrollbar (app/globals.css): varsayılan Windows çubuğu
            17 piksel genişliğinde ve ok düğmeli; menünün sağ kenarında
            uygulamanın geri kalanına ait olmayan bir kontrol gibi
            duruyordu. overscroll-contain, menünün sonuna gelindiğinde
            kaydırmanın arkadaki sayfaya taşmasını engeller. */}
        <div className="thin-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain pb-2">
          {nav}
        </div>

        <div className="mt-auto">
          {utilityBlock}
          {panelBlock}
          {footer}
        </div>
      </>
    )
  }

  return (
    <>
      {/* Masaüstü */}
      <aside
        id="app-sidebar"
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 flex-col bg-sidebar py-5 transition-[width] duration-200 ease-out md:flex print:hidden',
          collapsed ? 'w-16' : 'w-60'
        )}
      >
        {/* DARALT MARKA SATIRINDA, ÇIKIŞ KULLANICI SATIRINDA: ikisi art
            arda aynı görünümde durduğunda menüyü daraltmak isteyen
            kullanıcı oturumu kapatıyordu; artık menünün iki ucundalar. */}
        {inner(
          collapsed,
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-expanded={!collapsed}
            aria-controls="app-sidebar"
            aria-label={collapsed ? 'Menüyü genişlet' : 'Menüyü daralt'}
            title={collapsed ? 'Menüyü genişlet' : 'Menüyü daralt'}
            className="flex size-8 shrink-0 items-center justify-center rounded-md text-sidebar-foreground/65 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
        )}
      </aside>

      {/*
        Mobil başlık. h-14 yüksekliği rol layout'larındaki
        <main className="pt-14 md:pt-0"> ile eşleşmek zorunda.
      */}
      <div className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between gap-2 border-b border-sidebar-border bg-sidebar px-2 md:hidden print:hidden">
        <div className="flex min-w-0 items-center gap-1">
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="rounded-md p-2 text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
            aria-label={mobileOpen ? 'Menüyü kapat' : 'Menüyü aç'}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
          >
            {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
          <p className="truncate text-sm font-semibold text-sidebar-foreground">{title}</p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <ThemeToggle variant="sidebar" className="w-auto px-2" />
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Kullanıcı menüsü"
              className="flex size-8 items-center justify-center rounded-full bg-sidebar-accent text-xs font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent/70"
            >
              {userName.charAt(0).toUpperCase()}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel>
                <span className="block truncate">{userName}</span>
                <span className="block text-xs font-normal text-muted-foreground">
                  {roleLabel}
                </span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled={isPending} onClick={handleLogout}>
                <LogOut className="size-4 shrink-0" />
                Çıkış Yap
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-30 pt-14 md:hidden">
          <div
            // Sabit siyah: bg-foreground/40 token olduğu için koyu temada ters
            // dönüp beyaz bir perde oluyordu.
            className="absolute inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside
            ref={drawerRef}
            id="mobile-nav"
            // 85vw tavanı: 320px'lik telefonlarda çekmece ekranı tamamen
            // kaplayıp arkadaki perdeyi görünmez bırakıyordu.
            // Kaydırma artık inner()'ın orta bloğunda; burada da olsaydı
            // iç içe iki kaydırma alanı olur ve parmak hangisini
            // sürüklediği belirsizleşirdi.
            className="relative flex h-full w-[min(18rem,85vw)] flex-col overflow-hidden bg-sidebar py-6"
          >
            {inner(false)}
          </aside>
        </div>
      )}
    </>
  )
}
