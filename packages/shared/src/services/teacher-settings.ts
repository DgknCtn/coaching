import type { SupabaseClient } from '@supabase/supabase-js'
import { accountProfileSchema, firstIssue, passwordChangeSchema, termSchema, uuidSchema } from '../validation'
import { authErrorToTr, dbErrorToTr } from '../errors'

// ÖĞRETMEN AYARLARI, DÖNEMLER, DESTEK VE VERİ SİLME — web ve mobil için TEK
// uygulama (docs/mobile-plan.md §3.2). Çalışma alanı ve rol çağıranın
// oturum bağlamından gelir; yetki RLS ve RPC'lerde.

export type Ok = { success: true; error?: undefined }
export type Err = { error: string; success?: undefined }
export type Ctx = { workspaceId: string; profileId: string; role: string }

const ok: Ok = { success: true }

// ---------- Hesap ----------

export async function updateAccount(db: SupabaseClient, ctx: Ctx, fullName: string, workspaceName: string): Promise<Ok | Err> {
  const parsed = accountProfileSchema.safeParse({ fullName, workspaceName })
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error: profileError } = await db.rpc('update_my_profile', { p_full_name: parsed.data.fullName })
  if (profileError) return { error: dbErrorToTr(profileError.message) }
  // Alan adı yalnız sahibin (rename_workspace, K-02 sonrası tek yol).
  if (ctx.role === 'owner') {
    const { error } = await db.rpc('rename_workspace', { p_workspace_id: ctx.workspaceId, p_name: parsed.data.workspaceName })
    if (error) return { error: dbErrorToTr(error.message) }
  }
  return ok
}

export async function updateEmailNotifications(db: SupabaseClient, ctx: Ctx, enabled: boolean): Promise<Ok | Err> {
  if (typeof enabled !== 'boolean') return { error: 'Geçersiz değer.' }
  const { error } = await db.from('profiles').update({ email_notifications: enabled }).eq('id', ctx.profileId)
  if (error) return { error: dbErrorToTr(error.message) }
  return ok
}

/** Mevcut şifre bir kez daha girişle doğrulanır, sonra değiştirilir. */
export async function changePassword(db: SupabaseClient, currentPassword: string, password: string, passwordConfirm: string): Promise<Ok | Err> {
  const parsed = passwordChangeSchema.safeParse({ currentPassword, password, passwordConfirm })
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user?.email) return { error: 'Oturum bulunamadı.' }
  const { error: signInError } = await db.auth.signInWithPassword({ email: user.email, password: parsed.data.currentPassword })
  if (signInError) return { error: 'Mevcut şifreniz hatalı.' }
  const { error } = await db.auth.updateUser({ password: parsed.data.password })
  if (error) return { error: authErrorToTr(error.message) }
  return ok
}

// ---------- Dönemler ----------

export async function createTerm(db: SupabaseClient, ctx: Ctx, name: string, startDate?: string, endDate?: string): Promise<Ok | Err> {
  const parsed = termSchema.safeParse({ name, startDate, endDate })
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db.from('academic_terms').insert({
    workspace_id: ctx.workspaceId,
    name,
    start_date: startDate || null,
    end_date: endDate || null,
    status: 'draft',
    created_by_profile_id: ctx.profileId,
  })
  if (error) return { error: dbErrorToTr(error.message) }
  return ok
}

export async function updateTerm(db: SupabaseClient, ctx: Ctx, termId: string, name: string, startDate?: string, endDate?: string): Promise<Ok | Err> {
  const parsed = termSchema.safeParse({ name, startDate, endDate })
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db
    .from('academic_terms')
    .update({ name: parsed.data.name, start_date: parsed.data.startDate || null, end_date: parsed.data.endDate || null })
    .eq('id', termId)
    .eq('workspace_id', ctx.workspaceId)
  if (error) return { error: dbErrorToTr(error.message) }
  return ok
}

/** Tek aktif dönem: öncekini tamamlanmış yapar, seçileni etkinleştirir. */
/**
 * Yeni çalışma alanında dönem yoktur ve dönemsiz kitap atanamaz. İlk haftada
 * içinde bulunulan öğretim yılı (temmuzda döner) etkin açılır; herhangi bir
 * dönem varsa karar öğretmenindir, dokunulmaz.
 */
export async function ensureFirstTerm(db: SupabaseClient, ctx: Ctx, today: string): Promise<Ok | Err> {
  const { count, error: readError } = await db.from('academic_terms').select('id', { count: 'exact', head: true }).eq('workspace_id', ctx.workspaceId)
  if (readError) return { error: dbErrorToTr(readError.message) }
  if (count) return ok
  const [year, month] = today.split('-').map(Number)
  const start = month >= 7 ? year : year - 1
  const { error } = await db.from('academic_terms').insert({ workspace_id: ctx.workspaceId, name: `${start}-${start + 1}`, status: 'active', created_by_profile_id: ctx.profileId })
  if (error) return { error: dbErrorToTr(error.message) }
  return ok
}

export async function setTermActive(db: SupabaseClient, ctx: Ctx, termId: string): Promise<Ok | Err> {
  const parsed = uuidSchema.safeParse(termId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  await db.from('academic_terms').update({ status: 'completed' }).eq('workspace_id', ctx.workspaceId).eq('status', 'active')
  const { error } = await db.from('academic_terms').update({ status: 'active' }).eq('id', parsed.data).eq('workspace_id', ctx.workspaceId)
  if (error) return { error: dbErrorToTr(error.message) }
  return ok
}

export async function archiveTerm(db: SupabaseClient, ctx: Ctx, termId: string): Promise<Ok | Err> {
  const parsed = uuidSchema.safeParse(termId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db.from('academic_terms').update({ status: 'archived' }).eq('id', parsed.data).eq('workspace_id', ctx.workspaceId)
  if (error) return { error: dbErrorToTr(error.message) }
  return ok
}

// ---------- Destek ----------

const SUBJECT_MIN = 3
const SUBJECT_MAX = 200
const BODY_MAX = 5000

export async function openTicket(db: SupabaseClient, ctx: Ctx, subject: string, body: string, category: string): Promise<{ ticketId: string; error?: undefined } | Err> {
  const s = subject.trim()
  const b = body.trim()
  if (s.length < SUBJECT_MIN || s.length > SUBJECT_MAX) return { error: 'Konu 3 ile 200 karakter arasında olmalı.' }
  if (b.length < 1 || b.length > BODY_MAX) return { error: 'Mesaj boş olamaz ve 5000 karakteri aşamaz.' }
  const { data, error } = await db.rpc('open_support_ticket', { p_workspace_id: ctx.workspaceId, p_subject: s, p_body: b, p_category: category || 'genel' })
  if (error) return { error: dbErrorToTr(error.message) }
  return { ticketId: (data as unknown as { ticket_id: string }).ticket_id }
}

export async function replyTicket(db: SupabaseClient, ticketId: string, body: string): Promise<Ok | Err> {
  const t = body.trim()
  if (t.length < 1 || t.length > BODY_MAX) return { error: 'Mesaj boş olamaz ve 5000 karakteri aşamaz.' }
  const { error } = await db.rpc('reply_support_ticket', { p_ticket_id: ticketId, p_body: t })
  if (error) return { error: dbErrorToTr(error.message) }
  return ok
}

export async function closeTicket(db: SupabaseClient, ticketId: string): Promise<Ok | Err> {
  const { error } = await db.rpc('close_support_ticket', { p_ticket_id: ticketId })
  if (error) return { error: dbErrorToTr(error.message) }
  return ok
}

// ---------- Veri silme (Apple 5.1.1(v), KVKK) ----------

/** Çalışma alanının tamamı için silme talebi; 30 gün bekler, iptal edilebilir. */
export async function requestWorkspaceDeletion(db: SupabaseClient, ctx: Ctx, reason: string): Promise<{ requestId?: string; error?: undefined } | Err> {
  const { data, error } = await db.rpc('request_data_deletion', {
    p_workspace_id: ctx.workspaceId,
    p_scope: 'workspace',
    p_student_id: null,
    p_reason: reason.trim() || null,
  })
  if (error) return { error: dbErrorToTr(error.message) }
  return { requestId: (data as unknown as { request_id: string })?.request_id }
}

export async function cancelDeletion(db: SupabaseClient, requestId: string): Promise<Ok | Err> {
  const { error } = await db.rpc('cancel_data_deletion', { p_request_id: requestId })
  if (error) return { error: dbErrorToTr(error.message) }
  return ok
}
