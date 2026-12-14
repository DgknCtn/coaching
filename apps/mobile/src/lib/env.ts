import { z } from 'zod'

// YALNIZ PUBLIC DEĞERLER (apps/web/tests/mobile-no-secrets.test.ts).
// Supabase anon anahtarı herkese açıktır; veriyi RLS korur. Sunucuya özel
// her iş EXPO_PUBLIC_API_URL'deki /api/mobile/* uçlarından yapılır.
//
// DOĞRULAMA AÇILIŞTA: eksik ya da bozuk değer uygulamayı yarı çalışır
// bırakmaz, hangi değişkenin sorunlu olduğunu söyleyen tek bir hata verir.
// Sentry DSN'i ve EAS proje kimliği isteğe bağlı: yokken o özellik kapalı.

const optionalText = z
  .string()
  .trim()
  .optional()
  .transform(v => (v ? v : undefined))

export const envSchema = z.object({
  supabaseUrl: z.url({ message: 'EXPO_PUBLIC_SUPABASE_URL geçerli bir adres değil' }),
  supabaseAnonKey: z.string().min(1, { message: 'EXPO_PUBLIC_SUPABASE_ANON_KEY tanımlı değil' }),
  apiUrl: z.url({ message: 'EXPO_PUBLIC_API_URL geçerli bir adres değil' }).transform(u => u.replace(/\/+$/, '')),
  sentryDsn: optionalText.pipe(z.url({ message: 'EXPO_PUBLIC_SENTRY_DSN geçerli bir adres değil' }).optional()),
  easProjectId: optionalText,
})

export type Env = z.infer<typeof envSchema>

/** Ham değerleri doğrular; hata mesajı değişken adlarını Türkçe sıralar. */
export function parseEnv(raw: Record<keyof Env, string | undefined>): Env {
  const result = envSchema.safeParse(raw)
  if (result.success) return result.data
  const missing = result.error.issues.map(i => {
    const key = String(i.path[0] ?? '')
    return i.code === 'invalid_type' ? `${ENV_NAMES[key as keyof Env] ?? key} tanımlı değil` : i.message
  })
  throw new Error(`Ortam değişkenleri eksik ya da hatalı (apps/mobile/.env.local): ${missing.join('; ')}`)
}

const ENV_NAMES: Record<keyof Env, string> = {
  supabaseUrl: 'EXPO_PUBLIC_SUPABASE_URL',
  supabaseAnonKey: 'EXPO_PUBLIC_SUPABASE_ANON_KEY',
  apiUrl: 'EXPO_PUBLIC_API_URL',
  sentryDsn: 'EXPO_PUBLIC_SENTRY_DSN',
  easProjectId: 'EXPO_PUBLIC_EAS_PROJECT_ID',
}

// DOĞRUDAN process.env.EXPO_PUBLIC_X: Expo bu değerleri yalnız bu yazımda
// pakete gömer; nesneyle ya da değişken adıyla okumak boş döner.
export const env = parseEnv({
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  apiUrl: process.env.EXPO_PUBLIC_API_URL,
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  easProjectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID,
})

/** Web sayfaları (gizlilik, koşullar, şifremi unuttum) için site adresi. */
export const SITE_URL = env.apiUrl
