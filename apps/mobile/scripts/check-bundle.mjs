// DERLENMİŞ MOBİL PAKETİNDE SIR TARAMASI (docs/mobile-plan.md §3.1).
//
// Kaynak taraması (apps/web/tests/mobile-no-secrets.test.ts) bir bağımlılığın
// ya da derleme zamanı değişkeninin pakete taşıdığı sırrı göremez. Bu betik
// `expo export` çıktısındaki her dosyayı ikili olarak tarar.
// Kullanım: node scripts/check-bundle.mjs <export-klasörü>
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
if (!dir) {
  console.error('Kullanım: node scripts/check-bundle.mjs <export-klasörü>')
  process.exit(2)
}

const PATTERNS = [
  /SUPABASE_SERVICE_ROLE_KEY/,
  /"role"\s*:\s*"service_role"/,
  /STUDENT_LOGIN_SECRET/,
  /AI_GATEWAY_API_KEY/,
  /CRON_SECRET/,
  /IYZICO_(API|SECRET)/,
  /GOOGLE_CLIENT_SECRET/,
  /EXPO_ACCESS_TOKEN/,
  /sk_live_[0-9a-zA-Z]{10,}/,
  /-----BEGIN (RSA |EC )?PRIVATE KEY-----/,
]

const walk = d =>
  readdirSync(d).flatMap(n => {
    const p = join(d, n)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })

const files = walk(dir)
let bad = 0
for (const f of files) {
  const text = readFileSync(f).toString('latin1')
  for (const re of PATTERNS) {
    if (re.test(text)) {
      console.error(`SIR BULUNDU: ${f} → ${re}`)
      bad++
    }
  }
}
if (!files.some(f => f.endsWith('.hbc') || f.endsWith('.js'))) {
  console.error('Taranacak paket bulunamadı; export başarısız olmuş olabilir.')
  process.exit(2)
}
console.log(`${files.length} dosya tarandı, ${bad} bulgu.`)
process.exit(bad ? 1 : 0)
