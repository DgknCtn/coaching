import { createElement } from 'react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { OnboardingChecklist } from '@/components/shared/onboarding-checklist'
import { AuthShell } from '@/components/shared/auth-shell'
import { GuidedDemo } from '@/components/marketing/demo/guided-demo'

// DEMO, KAYIT, KURULUM (web-ux-plan §5, §6): kayıttan ilk ödeve üç adım.
vi.mock('next/navigation', () => ({ usePathname: () => '/demo', useRouter: () => ({ push: () => {} }) }))
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const T = 'app/(dashboard)/teacher'
const checklist = (state: Parameters<typeof OnboardingChecklist>[0]['state'], firstStudentId: string | null = null) =>
  renderToStaticMarkup(createElement(OnboardingChecklist, { state, firstStudentId }))

describe('kurulum kartı', () => {
  it('öğrenci → ödev → giriş; dönem ve kitap ayrı adım değil', () => {
    const html = checklist({ hasStudent: false, hasHomework: false, hasMemberLogin: false })
    expect(html.match(/<li/g)).toHaveLength(3)
    expect(html.indexOf('Öğrencinizi ekleyin')).toBeLessThan(html.indexOf('İlk ödevi verin'))
    expect(html.indexOf('İlk ödevi verin')).toBeLessThan(html.indexOf('Girişi gönderin'))
    expect(html).not.toMatch(/dönem|havuz/i)
  })
  it('sıradaki adım doğru yere götürür; bitince kart kalkar', () => {
    expect(checklist({ hasStudent: true, hasHomework: false, hasMemberLogin: false }, 'o1')).toContain('/teacher/students/o1/homework/new')
    expect(checklist({ hasStudent: true, hasHomework: true, hasMemberLogin: false }, 'o1')).toContain('/teacher/ilk-hafta/o1')
    expect(checklist({ hasStudent: true, hasHomework: true, hasMemberLogin: true }, 'o1')).toBe('')
  })
})

describe('ilk hafta kendiliğinden kurulur', () => {
  it('ilk öğrenciyle dönem açılır, ilk ödevle hafta açılır (mobille aynı kural)', () => {
    expect(read(`${T}/students/actions.ts`)).toMatch(/ensureFirstTerm\(/)
    // Yalnız alanın İLK ödevinde: sonrakilerde hafta penceresi sorar.
    expect(read(`${T}/students/[studentId]/homework/new/actions.ts`)).toMatch(/first: count === 0/)
    expect(read(`${T}/students/[studentId]/homework/new/homework-builder.tsx`)).toMatch(/needsTransition && firstHomework\) return confirmTransition\(\)/)
  })
  it('kitabı olmayan öğretmen kitabı ödev ekranında seçer', () => {
    expect(read(`${T}/students/[studentId]/homework/new/page.tsx`)).toMatch(/<FirstBook /)
  })
})

describe('kayıt ekranı', () => {
  it('üç rol kutusu yok; adımlar verilirse sırayla yazar', () => {
    const html = renderToStaticMarkup(
      createElement(AuthShell, { title: 't', description: 'd', hero: { title: 'İlk ödeve 3 adım', steps: ['a', 'b', 'c'] } } as Parameters<typeof AuthShell>[0])
    )
    expect(html).toContain('bg-canvas-warm')
    expect(html).not.toContain('Yalnız kendi öğrencisinin')
    expect(html.match(/<li[ >]/g)).toHaveLength(3)
  })
})

describe('demo', () => {
  it('üç adımlı görevle açılır, ilk iş onay', () => {
    const html = renderToStaticMarkup(createElement(GuidedDemo))
    expect(html).toContain('1 / 3')
    expect(html).toContain('Onayla')
    expect(read('app/demo/page.tsx').indexOf('<GuidedDemo')).toBeLessThan(read('app/demo/page.tsx').indexOf('<DemoTabs'))
    expect(read('app/demo/page.tsx')).toContain('Kendi öğrencilerinizle deneyin')
  })
})
