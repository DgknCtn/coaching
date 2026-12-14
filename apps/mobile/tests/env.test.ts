import { parseEnv } from '@/lib/env'

// Ortam doğrulaması: eksik ya da bozuk değerde tek, Türkçe ve değişken
// adını söyleyen hata; isteğe bağlı değerler boşken kapalı.
const base = {
  supabaseUrl: 'https://x.supabase.co',
  supabaseAnonKey: 'anon',
  apiUrl: 'https://site.test/',
  sentryDsn: undefined,
  easProjectId: undefined,
}

test('geçerli değerler; adresin sonundaki / atılır, isteğe bağlılar boş', () => {
  expect(parseEnv(base)).toEqual({ ...base, apiUrl: 'https://site.test', sentryDsn: undefined, easProjectId: undefined })
})

test('boş DSN ve proje kimliği kapalı sayılır', () => {
  expect(parseEnv({ ...base, sentryDsn: '  ', easProjectId: '' })).toMatchObject({ sentryDsn: undefined, easProjectId: undefined })
})

test('eksik zorunlu değer adını söyler', () => {
  expect(() => parseEnv({ ...base, supabaseAnonKey: undefined })).toThrow(/EXPO_PUBLIC_SUPABASE_ANON_KEY tanımlı değil/)
  expect(() => parseEnv({ ...base, apiUrl: undefined })).toThrow(/EXPO_PUBLIC_API_URL tanımlı değil/)
})

test('bozuk adres ve DSN reddedilir', () => {
  expect(() => parseEnv({ ...base, supabaseUrl: 'supabase' })).toThrow(/EXPO_PUBLIC_SUPABASE_URL geçerli bir adres değil/)
  expect(() => parseEnv({ ...base, sentryDsn: 'dsn' })).toThrow(/EXPO_PUBLIC_SENTRY_DSN/)
})
