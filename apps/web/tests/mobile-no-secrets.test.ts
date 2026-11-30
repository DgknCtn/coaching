import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { REPO_ROOT } from './helpers/repo'

// MOBİL PAKETE SIR GİREMEZ (docs/mobile-plan.md §3.1, Denetim 2026-11).
//
// Mobil uygulamanın kodu ve yapılandırması herkesin telefonuna iner.
// Servis anahtarı, PIN HMAC sırrı, AI/ödeme/cron anahtarları burada
// olursa 163–165'te kapatılan her açık geri açılmış olur. Sunucuya özel
// işler /api/mobile/* uçlarından yapılır. Bu test kaynağı tarar; CI'daki
// "Mobil" işi ayrıca derlenmiş paketi tarar (apps/mobile/scripts/check-bundle.mjs).

const MOBILE = join(REPO_ROOT, 'apps/mobile')

function sources(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    if (['node_modules', '.expo', 'ios', 'android', 'dist'].includes(e.name)) return []
    const p = join(dir, e.name)
    return e.isDirectory() ? sources(p) : /\.(ts|tsx|js|mjs|json)$/.test(e.name) ? [p] : []
  })
}

const files = [...sources(join(MOBILE, 'src')), join(MOBILE, 'app.config.ts')]
const read = (f: string) => readFileSync(f, 'utf8')

describe('mobil uygulamada sır ve sunucu kodu yok', () => {
  it('taranacak dosya var', () => {
    expect(files.length).toBeGreaterThan(1)
  })

  it('sır adları geçmiyor', () => {
    const re = /SERVICE_ROLE|service_role|STUDENT_LOGIN_SECRET|AI_GATEWAY_API_KEY|CRON_SECRET|IYZICO_|GOOGLE_CLIENT_SECRET|CALENDAR_TOKEN|EXPO_ACCESS_TOKEN|SMTP_/
    expect(files.filter(f => re.test(read(f)))).toEqual([])
  })

  it('uygulama kodu yalnız EXPO_PUBLIC_* okur', () => {
    const ihlal = sources(join(MOBILE, 'src')).flatMap(f =>
      [...read(f).matchAll(/process\.env\.([A-Z0-9_]+)/g)]
        .map(m => m[1])
        .filter(n => !n.startsWith('EXPO_PUBLIC_'))
        .map(n => `${f}: ${n}`)
    )
    expect(ihlal).toEqual([])
  })

  it('yapılandırma derleme zamanında yalnız APP_VARIANT ve EXPO_PUBLIC_* okur', () => {
    const names = [...read(join(MOBILE, 'app.config.ts')).matchAll(/process\.env\.([A-Z0-9_]+)/g)].map(m => m[1])
    expect(names.filter(n => n !== 'APP_VARIANT' && !n.startsWith('EXPO_PUBLIC_'))).toEqual([])
  })

  it('sunucuya özel modüller içe aktarılmıyor', () => {
    const re = /from ['"](server-only|next\/[^'"]*|@iz\/web[^'"]*)['"]|supabase\/(server|service)/
    expect(files.filter(f => re.test(read(f)))).toEqual([])
  })

  it('WebView bağımlılığı yok (Apple 4.2, Google OAuth)', () => {
    const pkg = JSON.parse(read(join(MOBILE, 'package.json')))
    expect(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })).not.toContain('react-native-webview')
  })
})
