// YALNIZ PUBLIC DEĞERLER (apps/web/tests/mobile-no-secrets.test.ts).
// Supabase anon anahtarı herkese açıktır; veriyi RLS korur. Sunucuya özel
// her iş EXPO_PUBLIC_API_URL'deki /api/mobile/* uçlarından yapılır.

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`${name} tanımlı değil (apps/mobile/.env.local)`)
  return value
}

export const env = {
  supabaseUrl: required('EXPO_PUBLIC_SUPABASE_URL', process.env.EXPO_PUBLIC_SUPABASE_URL),
  supabaseAnonKey: required('EXPO_PUBLIC_SUPABASE_ANON_KEY', process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY),
  apiUrl: required('EXPO_PUBLIC_API_URL', process.env.EXPO_PUBLIC_API_URL).replace(/\/+$/, ''),
}

/** Web sayfaları (gizlilik, koşullar, şifremi unuttum) için site adresi. */
export const SITE_URL = env.apiUrl
