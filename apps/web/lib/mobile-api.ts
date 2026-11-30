import 'server-only'
import { NextResponse } from 'next/server'
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import type { z } from 'zod'

// MOBİL API ORTAK KATMANI (/api/mobile/*, docs/mobile-plan.md §3.4).
//
// Bu uçlar yalnız İZ mobil uygulaması için. Kurallar:
//   - Tarayıcıdan çağrı REDDEDİLİR: yerel uygulama `Origin` göndermez,
//     tarayıcı gönderir. CORS başlığı hiç yok. Böylece uçlar web'e ikinci
//     bir giriş kapısı açmaz ve çerezle CSRF yüzeyi oluşmaz.
//   - Oturum çerezle değil, `Authorization: Bearer <access_token>` ile.
//     Belirteç Supabase'e doğrulatılır; veri erişimi o kullanıcının
//     belirteciyle RLS altında yapılır.
//   - Gövde boyutu ve biçimi zod ile sınırlanır.

export const MOBILE_JSON_LIMIT = 4_096

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

export function errorJson(error: string, status = 400) {
  return json({ error }, status)
}

/** Tarayıcı isteği mi? (`Origin` başlığı yalnız tarayıcıdan gelir.) */
export function rejectBrowser(request: Request): NextResponse | null {
  if (request.headers.get('origin')) return errorJson('Bu adres yalnız İZ uygulaması içindir.', 403)
  return null
}

export async function parseBody<T extends z.ZodType>(
  request: Request,
  schema: T
): Promise<{ data: z.infer<T> } | { response: NextResponse }> {
  const raw = await request.text().catch(() => '')
  if (raw.length > MOBILE_JSON_LIMIT) return { response: errorJson('İstek çok büyük.', 413) }
  let value: unknown
  try {
    value = raw ? JSON.parse(raw) : {}
  } catch {
    return { response: errorJson('Geçersiz istek.') }
  }
  const parsed = schema.safeParse(value)
  if (!parsed.success) return { response: errorJson('Geçersiz istek.') }
  return { data: parsed.data }
}

function url() {
  return process.env.NEXT_PUBLIC_SUPABASE_URL!
}
function anonKey() {
  return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
}

/**
 * Oturumu SAKLAMAYAN istemci. Giriş uçları bununla oturum açar ve dönen
 * belirteçleri cihaza iletir; sunucuda hiçbir şey kalmaz.
 */
export function ephemeralClient(): SupabaseClient {
  return createClient(url(), anonKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

/**
 * `Bearer` belirteciyle kullanıcının kendi istemcisi (RLS altında).
 * Belirteç geçersizse null.
 */
export async function bearerClient(request: Request): Promise<{ supabase: SupabaseClient; user: User } | null> {
  const header = request.headers.get('authorization') ?? ''
  const match = /^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(header)
  if (!match) return null
  const supabase = createClient(url(), anonKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${match[1]}` } },
  })
  const { data, error } = await supabase.auth.getUser(match[1])
  if (error || !data.user) return null
  return { supabase, user: data.user }
}

/**
 * Bearer kullanıcısının bu çalışma alanında ÖĞRETMEN ya da SAHİP olduğunu
 * doğrular. Çalışma alanı istekten gelir ama ona güvenilmez: üyelik
 * kullanıcının kendi belirteciyle (RLS altında) okunur.
 */
export async function teacherFromBearer(
  request: Request,
  workspaceId: string
): Promise<{ supabase: SupabaseClient; user: User; profileId: string } | null> {
  const auth = await bearerClient(request)
  if (!auth) return null
  const { data: profile } = await auth.supabase.from('profiles').select('id').eq('auth_user_id', auth.user.id).maybeSingle()
  if (!profile) return null
  const { data: member } = await auth.supabase
    .from('workspace_members')
    .select('role')
    .eq('profile_id', profile.id)
    .eq('workspace_id', workspaceId)
    .eq('status', 'active')
    .in('role', ['owner', 'teacher'])
    .limit(1)
    .maybeSingle()
  if (!member) return null
  return { supabase: auth.supabase, user: auth.user, profileId: profile.id as string }
}
