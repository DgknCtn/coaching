import { packageChoice, PLAN_PATH } from '@/lib/billing/package-choice'
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import type { Database } from '@/types/database'
import {
  ACTIVE_WORKSPACE_COOKIE,
  resolveActiveWorkspaceId,
  rolesInWorkspace,
  type WorkspaceMembership,
} from '@/lib/active-workspace'
import {
  ROLE_CACHE_COOKIE,
  ROLE_CACHE_MAX_AGE_SECONDS,
  parseRoleCache,
  serializeRoleCache,
} from '@/lib/role-cache'
import {
  REFERRAL_COOKIE,
  REFERRAL_MAX_AGE_SECONDS,
  normalizeReferralCode,
} from '@/lib/referral-code'
import { areaFor, hasAreaAccess, homeForRoles, isPublicPath, needsSecondFactor, secondFactorPreference } from '@/lib/route-access'

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })
  const { pathname } = request.nextUrl

  // ---- PARTNER ATIF YAKALAMA (059) ----
  //
  // `?ref=KOD` ile gelen ziyaretçinin kodu ÇEREZE yazılır. Sorgu
  // parametresi olarak taşınsaydı, kullanıcı Google ile kaydolurken
  // tarayıcı Google'a gidip dönerken kaybolurdu.
  //
  // Biçim kuralı lib/referral-code.ts'te: middleware (Edge), sunucu
  // aksiyonu ve testler aynı kuralı kullanıyor. Üç yerde elle
  // tekrarlansaydı biri düzeltilirken diğerleri unutulurdu.
  //
  // AUTH'TAN ÖNCE: atıf yakalama oturumdan bağımsızdır ve herkese açık
  // sayfalarda olur; aşağıdaki erken dönüşün onu atlamaması gerekiyor.
  const code = normalizeReferralCode(request.nextUrl.searchParams.get('ref'))
  if (code) {
    supabaseResponse.cookies.set(REFERRAL_COOKIE, code, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: REFERRAL_MAX_AGE_SECONDS,
      secure: process.env.NODE_ENV === 'production',
    })
  }

  // Herkese açık rota: hiçbir ağ turu ödemeden çık. Tek istisna, giriş
  // yapmış kullanıcının /login ya da /register'a gitmesi — orada oturumun
  // var olup olmadığını bilmemiz gerekiyor.
  const isAuthPage = pathname === '/login' || pathname === '/register' || pathname === '/giris'
  if (isPublicPath(pathname) && !isAuthPage) return supabaseResponse

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // getUser() DEĞİL getClaims(): getUser HER çağrıda Supabase Auth
  // sunucusuna bir HTTP isteği atar. getClaims, proje asimetrik imzalama
  // anahtarı kullanıyorsa JWT'yi YERELDE doğrular (sıfır ağ turu);
  // kullanmıyorsa aynı sunucu doğrulamasına düşer. Yani hiçbir durumda
  // eskisinden yavaş değil, tipik durumda gezinme başına bir tur ucuz.
  const { data: claimsData } = await supabase.auth.getClaims()
  const userId = claimsData?.claims?.sub ?? null

  // Giriş yapmış kullanıcı auth sayfasına gitmeye çalışıyor.
  //
  // ============================================================
  // BURADA getClaims() YETMEZ — KULLANICIYI DIŞARIDA KİLİTLER
  // ============================================================
  // getClaims JWT'yi YEREL doğruluyor: imza ve süre tutuyorsa "oturum
  // var" der. Ama oturum SUNUCUDA iptal edilmiş olabilir — şifre başka
  // bir cihazdan değiştirilmiş, oturum uzaktan sonlandırılmış, yenileme
  // jetonu düşmüş ya da proje anahtarları döndürülmüş olabilir. Bu
  // durumda erişim jetonu hâlâ "geçerli görünür" ama hiçbir işe yaramaz.
  //
  // GÖZLENEN ARIZA: /login açılıyor, middleware çerezi geçerli sanıp
  // /'a atıyor; ana sayfa ise getUser() ile SUNUCUYA soruyor, "oturum
  // yok" cevabını alıp tanıtım sayfasını çiziyor. Kullanıcı "Giriş Yap"a
  // bastıkça tanıtım sayfasına dönüyor ve giriş ekranına ULAŞAMIYOR.
  // Çıkış yapması da mümkün değil, çünkü çıkış oturum gerektiriyor.
  //
  // ÇÖZÜM, PERFORMANSI BOZMADAN: yalnız BU İKİ SAYFADA sunucuya
  // soruluyor. getClaims'in getirdiği kazanç her gezinmede bir ağ turu
  // tasarrufuydu; /login ve /register ise oturumu olan bir kullanıcının
  // neredeyse hiç uğramadığı iki sayfa. Yönlendirme kararının burada
  // KESİN olması, tasarruf edilen turdan kıyas kabul etmez biçimde
  // değerli.
  if (userId && isAuthPage) {
    const { data: { user } } = await supabase.auth.getUser()

    if (user) {
      const dashboardUrl = request.nextUrl.clone()
      // Girişli öğretmen vitrinde "Hemen satın al"a bastıysa plan sayfasına;
      // öğretmen değilse o sayfa kendi paneline gönderir.
      const buying = packageChoice(Object.fromEntries(request.nextUrl.searchParams)) !== null
      dashboardUrl.pathname = buying ? PLAN_PATH : '/'
      return NextResponse.redirect(dashboardUrl)
    }

    // Çerez var ama sunucu tanımıyor: kullanıcı gerçekte giriş yapmamış.
    // Giriş sayfası GÖSTERİLİR ve ölü çerez temizlenir — aksi hâlde
    // kullanıcı giriş yapana kadar her istekte aynı boşa turu öderdi.
    // Rol önbelleği de düşürülüyor: sahibi olmayan bir role ait.
    supabaseResponse.cookies.delete(ROLE_CACHE_COOKIE)
    return supabaseResponse
  }

  // Giriş yapmamış kullanıcı korumalı rotaya girmeye çalışıyor
  if (!userId) {
    if (isPublicPath(pathname)) return supabaseResponse
    const loginUrl = request.nextUrl.clone()
    loginUrl.pathname = '/login'
    return NextResponse.redirect(loginUrl)
  }

  // İKİ AŞAMALI DOĞRULAMA (§6.1): doğrulayıcı kurmuş hesap, oturumu aal2
  // olmadan hiçbir panele giremez. Seviye oturum çerezinden okunur; ağ
  // turu yok. Rol alanından ÖNCE: /admin ve /partner da kapsamda.
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  // Kullanıcı o panelde kod sorulmamasını seçtiyse geçilir: öğretmen
  // paneli (189) ya da yönetim paneli (192), ayrı tercihler. Tercih YALNIZ
  // kod gerekecekken okunur (tek sorgu).
  let skipByPreference = false
  if (needsSecondFactor(pathname, aal)) {
    const column = secondFactorPreference(pathname)
    const { data: pref } = await supabase
      .from('mfa_preferences' as never)
      .select(column)
      .eq('auth_user_id', userId)
      .maybeSingle()
    skipByPreference = (pref as Record<string, boolean> | null)?.[column] === true
  }
  if (needsSecondFactor(pathname, aal) && !skipByPreference) {
    const url = request.nextUrl.clone()
    url.pathname = '/iki-asamali'
    url.search = ''
    url.searchParams.set('next', `${pathname}${request.nextUrl.search}`)
    return NextResponse.redirect(url)
  }

  const area = areaFor(pathname)
  if (!area) return supabaseResponse

  const preferredWorkspaceId =
    request.cookies.get(ACTIVE_WORKSPACE_COOKIE)?.value ?? null
  const now = Math.floor(Date.now() / 1000)

  /**
   * Rolleri veritabanından çözer ve önbelleğe yazar.
   *
   * Profil ve üyelikler TEK sorguda alınır: bunlar iki ayrı istek olarak
   * yapıldığında her sayfa gezinmesine (ve her prefetch'e) fazladan bir
   * gidiş-dönüş biniyordu. Gömülü select aynı veriyi tek turda döner.
   *
   * `null` dönmesi "profil yok" demektir — çağıran /login'e yönlendirir.
   */
  const loadRolesFromDb = async (): Promise<{ roles: string[] } | null> => {
    const { data: profile } = await supabase
      .from('profiles')
      .select('id, default_workspace_id, workspace_members(role, workspace_id, status)')
      .eq('auth_user_id', userId)
      .maybeSingle()

    if (!profile) return null

    const members = (profile.workspace_members ?? []) as unknown as {
      role: string
      workspace_id: string
      status: string
    }[]

    // AKTİF WORKSPACE aynı fonksiyondan çözülür (lib/active-workspace.ts).
    // Middleware ile sunucu bileşenlerinin ayrı mantık kullanması, bu kod
    // tabanında zaten bir kez soruna yol açtı (assistant rolü): biri
    // erişim verirken diğeri reddediyordu. Tek kaynak, tek karar.
    const memberships: WorkspaceMembership[] = members
      .filter((m) => m.status === 'active')
      .map((m) => ({ workspaceId: m.workspace_id, role: m.role }))

    const workspaceId = resolveActiveWorkspaceId(
      memberships,
      preferredWorkspaceId,
      profile.default_workspace_id
    )
    const roles = rolesInWorkspace(memberships, workspaceId)

    supabaseResponse.cookies.set(
      ROLE_CACHE_COOKIE,
      serializeRoleCache({
        sub: userId,
        workspaceId,
        roles,
        exp: now + ROLE_CACHE_MAX_AGE_SECONDS,
      }),
      {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: ROLE_CACHE_MAX_AGE_SECONDS,
        secure: process.env.NODE_ENV === 'production',
      }
    )

    return { roles }
  }

  const cached = parseRoleCache(
    request.cookies.get(ROLE_CACHE_COOKIE)?.value,
    userId,
    preferredWorkspaceId,
    now
  )

  let roles = cached?.roles ?? null
  if (!roles) {
    const fresh = await loadRolesFromDb()
    // Profil yok ya da varsayılan workspace atanmamış. Önceden bu dal
    // rol kontrolünü tamamen atlıyordu; sayfaya girildiğinde getXContext
    // zaten /login'e yönlendirdiği için sonuç aynıydı ama middleware'in
    // "ek savunma katmanı" olma iddiası bu durumda geçerli değildi.
    if (!fresh) {
      const url = request.nextUrl.clone()
      url.pathname = '/login'
      return NextResponse.redirect(url)
    }
    roles = fresh.roles
  }

  let hasAccess = hasAreaAccess(area, roles)

  // ÖNBELLEK ASİMETRİK KULLANILIR (bkz. lib/role-cache.ts): "erişim yok"
  // kararı asla eski ya da uydurulmuş bir çerezle verilmez —
  // yönlendirmeden önce veritabanına sorulur. Aksi hâlde davetini yeni
  // kabul etmiş bir kullanıcı bir dakika boyunca kendi panelinden
  // kilitlenirdi.
  if (!hasAccess && cached) {
    const fresh = await loadRolesFromDb()
    if (!fresh) {
      const url = request.nextUrl.clone()
      url.pathname = '/login'
      return NextResponse.redirect(url)
    }
    roles = fresh.roles
    hasAccess = hasAreaAccess(area, roles)
  }

  if (!hasAccess) {
    // Kullanıcıyı sahip olduğu role uygun panele yönlendir.
    //
    // HİÇ ROL YOKSA /erisim'e gidilir, /login'e değil: 052'den sonra
    // askıya alınmış ya da denemesi dolmuş bir çalışma alanının
    // üyelikleri RLS tarafından süzülüyor ve buraya boş bir rol
    // listesi olarak düşüyor. Bu kullanıcı yetkisiz değil,
    // ENGELLENMİŞ; giriş ekranına atmak ona doğru şifreyle tekrar
    // tekrar denemekten başka bir şey bırakmaz. /erisim sayfası
    // gerçekten yetkisizse zaten /login'e geri gönderir.
    const home = homeForRoles(roles)
    const url = request.nextUrl.clone()
    url.pathname = home
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    // API uçları BİLİNÇLİ OLARAK DIŞARIDA: her biri kendi kimlik
    // doğrulamasını yapıyor (ödeme uçlarında imza doğrulaması, diğer
    // yerlerde sunucu istemcisi + RLS). Middleware'in onları da
    // taraması, istek başına fazladan bir auth turu demekti.
    // Statik varlıklar ve font/resim uzantıları da dışarıda.
    '/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff|woff2|ttf|otf|txt|xml|webmanifest)$).*)',
  ],
}
