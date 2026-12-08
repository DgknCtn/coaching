import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { areaFor, canSkipSecondFactor, hasAreaAccess, homeForRoles, isPublicPath, needsSecondFactor } from '@/lib/route-access'
import { safeNextPath } from '@/lib/safe-next'

// ROL × ROTA MATRİSİ (İnceleme raporu §5.3).
//
// İki katman birlikte sınanır:
//   1. Middleware kararı (lib/route-access.ts): oturumsuz → /login,
//      yanlış panel → kendi paneli. Aşağıdaki `decide` middleware'deki
//      sırayı birebir izler.
//   2. Sayfa envanteri: app/ altındaki HER sayfa ya herkese açık, ya bir
//      rol alanında, ya da kendi bağlam korumasını (getXContext /
//      redirect('/login')) çağıran bilinen bir adreste. Yeni bir sayfa
//      bu üçünden birine girmeden eklenemez.

type Role = 'owner' | 'teacher' | 'student' | 'parent'
type Who = { signedIn: false } | { signedIn: true; roles: Role[] }

function decide(pathname: string, who: Who): 'allow' | string {
  if (isPublicPath(pathname)) return 'allow'
  if (!who.signedIn) return '/login'
  const area = areaFor(pathname)
  if (!area) return 'allow' // sayfanın kendi bağlam koruması karar verir
  return hasAreaAccess(area, who.roles) ? 'allow' : homeForRoles(who.roles)
}

const ANON: Who = { signedIn: false }
const as = (...roles: Role[]): Who => ({ signedIn: true, roles })

describe('middleware kararı', () => {
  const matrix: [string, Who, string][] = [
    // panel → beklenen
    ['/teacher', as('owner'), 'allow'],
    ['/teacher/ogrenciler', as('teacher'), 'allow'],
    ['/teacher', as('student'), '/student'],
    ['/teacher', as('parent'), '/parent'],
    ['/teacher', as(), '/erisim'],
    ['/teacher', ANON, '/login'],
    ['/student', as('student'), 'allow'],
    ['/student/odevler', as('owner'), '/teacher'],
    ['/student', as('parent'), '/parent'],
    ['/student', ANON, '/login'],
    ['/parent', as('parent'), 'allow'],
    ['/parent', as('teacher'), '/teacher'],
    ['/parent', as('student'), '/student'],
    ['/parent', ANON, '/login'],
    // Aynı alanda birden çok rol: öğrenci rolü öncelikli ev
    ['/parent', as('student', 'teacher'), '/student'],
    ['/teacher', as('parent', 'owner'), 'allow'],
    // Rol alanı dışı korumalı adresler: oturum şart, gerisi sayfada
    ['/admin', ANON, '/login'],
    ['/admin', as('teacher'), 'allow'],
    ['/partner', ANON, '/login'],
    ['/kurulum/odeme', ANON, '/login'],
    ['/update-password', ANON, '/login'],
    // Herkese açık
    ['/', ANON, 'allow'],
    ['/blog/lgs-koclugu', ANON, 'allow'],
    ['/invite/abc', ANON, 'allow'],
    ['/api/billing/callback', ANON, 'allow'],
    ['/gizlilik', ANON, 'allow'],
  ]
  it.each(matrix)('%s · %j → %s', (path, who, expected) => {
    expect(decide(path, who)).toBe(expected)
  })

  it('önek eşleşmesi segment sınırını aşmıyor sayılmaz: /blogger herkese açık değil', () => {
    expect(isPublicPath('/blogger')).toBe(false)
    expect(isPublicPath('/gizlilik-x')).toBe(false)
  })
})

// ------------------------------------------------------------
// SAYFA ENVANTERİ
// ------------------------------------------------------------
const APP = join(process.cwd(), 'app')

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return name === 'api' ? [] : pages(p)
    return name === 'page.tsx' ? [p] : []
  })
}

/** app/(dashboard)/teacher/[id]/page.tsx → /teacher/x */
function urlOf(file: string): string {
  const segs = relative(APP, dirname(file))
    .split(/[\\/]/)
    .filter(s => s && !/^\(.*\)$/.test(s))
    .map(s => (s.startsWith('[') ? 'x' : s))
  return '/' + segs.join('/')
}

/** Sayfa ve üstündeki layout'lar (app/'e kadar). */
function guardChain(file: string): string {
  let out = readFileSync(file, 'utf8')
  for (let d = dirname(file); d.startsWith(APP); d = dirname(d)) {
    const layout = join(d, 'layout.tsx')
    if (existsSync(layout)) out += readFileSync(layout, 'utf8')
    if (d === APP) break
  }
  return out
}

const GUARD = /get(Teacher|Student|Parent)Context\(|redirect\('\/login'\)/

// Rol alanı dışında, oturum isteyen ve korumasını kendisi yapan adresler.
const CONTEXT_GUARDED = ['/admin', '/partner', '/kurulum', '/erisim', '/hosgeldin', '/yonetici-dogrulama', '/iki-asamali']
// İstemci sayfası; şifre sıfırlama bağlantısının açtığı oturumla gelinir,
// oturumsuz istek middleware'de /login'e döner.
const CLIENT_ONLY = ['/update-password']

describe('sayfa envanteri', () => {
  const all = pages(APP).map(f => ({ file: relative(process.cwd(), f), url: urlOf(f), chain: guardChain(f) }))

  it('envanter boş değil', () => {
    expect(all.length).toBeGreaterThan(80)
  })

  it('her sayfa tam olarak bir sınıfta', () => {
    const unclassified = all
      .filter(p => {
        const classes = [
          isPublicPath(p.url),
          !!areaFor(p.url),
          CONTEXT_GUARDED.some(c => p.url === c || p.url.startsWith(c + '/')),
          CLIENT_ONLY.includes(p.url),
        ].filter(Boolean).length
        return classes !== 1
      })
      .map(p => `${p.url} (${p.file})`)
    expect(unclassified).toEqual([])
  })

  it('rol alanındaki ve bağlam korumalı her sayfanın zincirinde koruma var', () => {
    const unguarded = all
      .filter(p => !!areaFor(p.url) || CONTEXT_GUARDED.some(c => p.url === c || p.url.startsWith(c + '/')))
      .filter(p => !GUARD.test(p.chain))
      .map(p => p.file)
    expect(unguarded).toEqual([])
  })

  it('yönetim sayfaları platform yöneticisi denetiminden geçer', () => {
    const layout = readFileSync(join(APP, 'admin/layout.tsx'), 'utf8')
    expect(layout).toMatch(/is_platform_admin/)
  })
})

describe('iki aşamalı doğrulama yönlendirmesi', () => {
  it('doğrulayıcısı olan aal1 oturum ikinci aşamaya gider', () => {
    expect(needsSecondFactor('/teacher', { currentLevel: 'aal1', nextLevel: 'aal2' })).toBe(true)
    expect(needsSecondFactor('/admin', { currentLevel: 'aal1', nextLevel: 'aal2' })).toBe(true)
  })
  it('doğrulayıcısı olmayan ya da aal2 oturum etkilenmez', () => {
    expect(needsSecondFactor('/teacher', { currentLevel: 'aal1', nextLevel: 'aal1' })).toBe(false)
    expect(needsSecondFactor('/teacher', { currentLevel: 'aal2', nextLevel: 'aal2' })).toBe(false)
    expect(needsSecondFactor('/teacher', null)).toBe(false)
  })
  it('doğrulama sayfalarının kendisi döngüye girmez', () => {
    expect(needsSecondFactor('/iki-asamali', { currentLevel: 'aal1', nextLevel: 'aal2' })).toBe(false)
    expect(needsSecondFactor('/yonetici-dogrulama', { currentLevel: 'aal1', nextLevel: 'aal2' })).toBe(false)
  })
  it('dönüş adresi yalnız site içi', () => {
    expect(safeNextPath('/teacher/finans?ay=2026-12')).toBe('/teacher/finans?ay=2026-12')
    expect(safeNextPath('//evil.com')).toBe('/')
    expect(safeNextPath('https://evil.com')).toBe('/')
    expect(safeNextPath('/\\evil.com')).toBe('/')
    expect(safeNextPath(undefined)).toBe('/')
  })
})

describe('öğretmen panelinde kod sorulmaması (189)', () => {
  it('muafiyet yönetim panelinde geçerli değil', () => {
    expect(canSkipSecondFactor('/teacher')).toBe(true)
    expect(canSkipSecondFactor('/teacher/ayarlar')).toBe(true)
    expect(canSkipSecondFactor('/admin')).toBe(false)
    expect(canSkipSecondFactor('/admin/fiyatlar')).toBe(false)
    expect(canSkipSecondFactor('/administrator')).toBe(true)
  })
  it('middleware tercihi yalnız ikinci aşama gerektiğinde, yolun paneline göre okur (192)', () => {
    const mw = readFileSync(join(process.cwd(), 'middleware.ts'), 'utf8')
    expect(mw).toMatch(/if \(needsSecondFactor\(pathname, aal\)\) \{\s+const column = secondFactorPreference\(pathname\)/)
    expect(mw).toMatch(/if \(needsSecondFactor\(pathname, aal\) && !skipByPreference\)/)
  })
  it('192: yönetim tercihi yalnız yöneticinin kendisi, kapatma aal2; yetki aal2 şartını korur', () => {
    const sql = readFileSync(join(process.cwd(), '../../supabase/migrations/192_mfa_admin_preference.sql'), 'utf8')
    expect(sql).toMatch(/IF p_skip AND COALESCE\(auth\.jwt\(\) ->> 'aal', ''\) <> 'aal2' THEN/)
    expect(sql).toMatch(/IF NOT COALESCE\(\(SELECT is_platform_admin FROM public\.profiles WHERE auth_user_id = v_auth_user_id\), FALSE\) THEN/)
    expect(sql).toMatch(/COALESCE\(auth\.jwt\(\) ->> 'aal', 'aal1'\) = 'aal2'\s+OR EXISTS \(SELECT 1 FROM public\.mfa_preferences m WHERE m\.auth_user_id = auth\.uid\(\) AND m\.skip_admin_panel\)/)
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.is_platform_admin\(\) FROM PUBLIC, anon;/)
  })
  it('189: tercih doğrudan yazılamaz; kapatma aal2 ister', () => {
    const sql = readFileSync(join(process.cwd(), '../../supabase/migrations/189_mfa_panel_preference.sql'), 'utf8')
    expect(sql).toMatch(/REVOKE ALL ON public\.mfa_preferences FROM PUBLIC, anon, authenticated;/)
    expect(sql).toMatch(/GRANT SELECT ON public\.mfa_preferences TO authenticated, service_role;/)
    expect(sql).toMatch(/IF p_skip AND COALESCE\(auth\.jwt\(\) ->> 'aal', ''\) <> 'aal2' THEN/)
  })
})

describe('ikinci aşama tercihi (189/192)', () => {
  it('yönetim yolları yönetim tercihine, diğerleri öğretmen tercihine bakar', async () => {
    const { secondFactorPreference } = await import('@/lib/route-access')
    expect(secondFactorPreference('/admin')).toBe('skip_admin_panel')
    expect(secondFactorPreference('/admin/mufredat')).toBe('skip_admin_panel')
    expect(secondFactorPreference('/teacher')).toBe('skip_teacher_panel')
    expect(secondFactorPreference('/administrator')).toBe('skip_teacher_panel')
  })
})
