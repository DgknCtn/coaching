import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { REPO_ROOT } from './helpers/repo'

// DENETİM 2026-11 · Y-04 — CI kalite kapısı 28 Eylül'den 29 Kasım'a dek
// geliştirme bağımlılıklarındaki uyarılar yüzünden kırmızıydı ve e2e işi
// hiç koşmadı. Bu test kapının üretim bağımlılıklarına sınırlı kaldığını
// ve e2e'nin kalite kapısına bağlı olarak koştuğunu sabitler.
const ci = readFileSync(join(REPO_ROOT, '.github/workflows/ci.yml'), 'utf8')
const code = ci.split('\n').filter(l => !l.trimStart().startsWith('#')).join('\n')

describe('CI yapılandırması (Y-04)', () => {
  it('audit yalnız üretim bağımlılıklarında ve yumuşatılmadan', () => {
    expect(code).toMatch(/run:\s*npm audit --omit=dev --audit-level=(critical|high)\s*$/m)
    expect(code).not.toMatch(/npm audit[^\n]*\|\|\s*true/)
  })
  it('e2e işi kalite kapısından sonra koşuyor', () => {
    expect(code).toMatch(/e2e:\n[\s\S]*?needs:\s*quality/)
    expect(code).toMatch(/run:\s*npm run e2e/)
  })
  it('pull request ve master push tetikliyor', () => {
    expect(code).toMatch(/on:\n\s+push:\n\s+branches:\s*\[master\]\n\s+pull_request:/)
  })
})
