import { Platform } from 'react-native'
import * as Application from 'expo-application'
import { env } from './env'
import { supabase } from './supabase'

// /api/mobile/* çağrıları. Oturum gerekiyorsa erişim belirteci Bearer
// olarak gider; çerez kullanılmaz. Sunucu tarayıcı isteğini reddettiği
// için Origin başlığı gönderilmez (yerel fetch zaten göndermez).

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string; status: number }

const USER_AGENT = `IZ/${Application.nativeApplicationVersion ?? '0'} (${Platform.OS} ${Platform.Version})`

export async function api<T>(
  path: string,
  options: { method?: 'GET' | 'POST'; body?: unknown; auth?: boolean } = {}
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'user-agent': USER_AGENT }
  if (options.auth) {
    const { data } = await supabase.auth.getSession()
    if (!data.session) return { ok: false, error: 'Oturum bulunamadı.', status: 401 }
    headers.authorization = `Bearer ${data.session.access_token}`
  }
  try {
    const res = await fetch(`${env.apiUrl}${path}`, {
      method: options.method ?? (options.body ? 'POST' : 'GET'),
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    })
    const json = (await res.json().catch(() => ({}))) as { error?: string } & T
    if (!res.ok) return { ok: false, error: json.error ?? 'Bir sorun oluştu; tekrar deneyin.', status: res.status }
    return { ok: true, data: json }
  } catch {
    return { ok: false, error: 'Bağlantı kurulamadı. İnternet bağlantınızı kontrol edin.', status: 0 }
  }
}
