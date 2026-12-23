import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { z } from 'zod'
import {
  extendTrialSchema,
  grantLicenseSchema,
  resolveOrderSchema,
  setStatusSchema,
  studentLimitSchema,
} from '@iz/shared/admin/action-schemas'
import type { AdminAccountRow, AdminActionRow, AuthEventRow, AuthSummaryRow, DeletionRow, PartnerRow, Revenue, SuspiciousRow, AdminTicketMessage, AdminTicketRow, Overview, SupportMetrics, SystemStatus, UserCounts, WorkspaceActivity, WorkspaceDetail, WorkspaceRow } from '@iz/shared/admin/types'
import type { InboxSources } from '@iz/shared/admin/inbox'
import { dbErrorToTr } from '@iz/shared/errors'
import { closeTicket, replyTicket } from '@iz/shared/services/teacher-settings'
import { confirmBiometric } from '@/features/biometric-lock'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'

// YÖNETİCİ VERİSİ (P8). Web /admin ile aynı RPC'ler; her biri kendi içinde
// is_platform_admin() (bayrak + aal2, 177) denetler. Servis anahtarı yok:
// çağrı kullanıcının kendi oturumuyla. Veriler cihaza KALICI yazılmaz
// (meta.persist=false): yönetici verisi telefonda birikmez.

export async function adminRpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw error
  return data as T
}

export type AdminPanel = { overview: Overview | null; counts: UserCounts | null; system: SystemStatus | null; inbox: InboxSources }

export function useAdminPanel() {
  return useQuery({
    queryKey: ['admin', 'panel'],
    meta: { persist: false },
    queryFn: async (): Promise<AdminPanel> => {
      // Listenin bir kaynağı düşerse panel yine açılır; ekran eksik olduğunu yazar.
      const [overview, counts, system, revenue, tickets, deletions, submissions] = await Promise.all([
        adminRpc<Overview[]>('admin_overview'),
        adminRpc<UserCounts[]>('admin_user_counts'),
        adminRpc<SystemStatus>('admin_system_status'),
        adminRpc<Revenue>('admin_revenue', { p_months: 1 }).catch(() => null),
        adminRpc<AdminTicketRow[]>('admin_list_tickets', { p_status: 'open', p_limit: 100 }).catch(() => null),
        adminRpc<DeletionRow[]>('admin_deletion_queue').catch(() => null),
        adminRpc<{ library_status: string }[]>('admin_list_library_submissions', { p_status: 'pending', p_limit: 100 }).catch(() => null),
      ])
      return {
        overview: overview?.[0] ?? null,
        counts: counts?.[0] ?? null,
        system: system ?? null,
        inbox: { revenue, tickets, deletions, submissions },
      }
    },
  })
}

// ------------------------------------------------------------------
// P8b · MÜŞTERİLER VE ÇALIŞMA ALANI
// ------------------------------------------------------------------

export function useAdminWorkspaces(search: string, status: string | null) {
  const q = search.trim()
  return useQuery({
    queryKey: ['admin', 'workspaces', q, status],
    meta: { persist: false },
    queryFn: () =>
      adminRpc<WorkspaceRow[]>('admin_list_workspaces', { p_search: q || null, p_limit: 200, p_status: status, p_plan: null, p_partner: null }),
  })
}

export type AdminWorkspace = { detail: WorkspaceDetail; activity: WorkspaceActivity | null; actions: AdminActionRow[] }

export function useAdminWorkspace(id: string | undefined) {
  return useQuery({
    queryKey: ['admin', 'workspace', id],
    enabled: !!id,
    meta: { persist: false },
    queryFn: async (): Promise<AdminWorkspace> => {
      const [detail, activity, actions] = await Promise.all([
        adminRpc<WorkspaceDetail>('admin_workspace_detail', { p_workspace_id: id }),
        adminRpc<WorkspaceActivity>('admin_workspace_activity', { p_workspace_id: id, p_days: 30 }).catch(() => null),
        adminRpc<AdminActionRow[]>('admin_list_actions', { p_limit: 10, p_offset: 0, p_workspace_id: id }).catch(() => []),
      ])
      return { detail, activity, actions: actions ?? [] }
    },
  })
}

/**
 * Çalışma alanı işlemleri. Sıra: girdi ortak şemayla doğrulanır (web ile
 * aynı sınırlar ve gerekçe) → BİYOMETRİK ONAY (her yıkıcı işlemde, plan
 * §8) → RPC. Yetki, sınırlar ve yönetim kaydı RPC'nin içinde, tek
 * işlemde (128): kayıt yazılamazsa işlem de olmaz.
 */
export type WorkspaceOp =
  | ({ kind: 'extendTrial' } & z.input<typeof extendTrialSchema>)
  | ({ kind: 'grantLicense' } & z.input<typeof grantLicenseSchema>)
  | ({ kind: 'studentLimit' } & z.input<typeof studentLimitSchema>)
  | ({ kind: 'setStatus' } & z.input<typeof setStatusSchema>)

export const WORKSPACE_OP_DONE: Record<WorkspaceOp['kind'], string> = {
  extendTrial: 'Deneme uzatıldı.',
  grantLicense: 'Lisans verildi.',
  studentLimit: 'Öğrenci limiti değişti.',
  setStatus: 'Çalışma alanının durumu değişti.',
}

function parseOp(op: WorkspaceOp): { rpc: string; args: Record<string, unknown> } {
  const fail = (e: z.ZodError) => {
    throw new Error(e.issues[0]?.message ?? 'Girdi geçersiz.')
  }
  switch (op.kind) {
    case 'extendTrial': {
      const r = extendTrialSchema.safeParse(op)
      if (!r.success) fail(r.error)
      const v = r.data!
      return { rpc: 'admin_extend_trial', args: { p_workspace_id: v.workspaceId, p_days: v.days, p_reason: v.reason } }
    }
    case 'grantLicense': {
      const r = grantLicenseSchema.safeParse(op)
      if (!r.success) fail(r.error)
      const v = r.data!
      return { rpc: 'admin_grant_license', args: { p_workspace_id: v.workspaceId, p_student_count: v.studentCount, p_months: v.months, p_reason: v.reason } }
    }
    case 'studentLimit': {
      const r = studentLimitSchema.safeParse(op)
      if (!r.success) fail(r.error)
      const v = r.data!
      return { rpc: 'admin_set_student_limit', args: { p_workspace_id: v.workspaceId, p_limit: v.limit, p_reason: v.reason } }
    }
    case 'setStatus': {
      const r = setStatusSchema.safeParse(op)
      if (!r.success) fail(r.error)
      const v = r.data!
      return { rpc: 'admin_set_workspace_status', args: { p_workspace_id: v.workspaceId, p_status: v.status, p_reason: v.reason } }
    }
  }
}

export function useWorkspaceOp() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (op: WorkspaceOp) => {
      const { rpc, args } = parseOp(op)
      if (!(await confirmBiometric('Yönetim işlemini onaylayın'))) throw new Error('İşlem onaylanmadı.')
      const { error } = await supabase.rpc(rpc, args)
      if (error) throw new Error(dbErrorToTr(error.message))
    },
    onSuccess: (_r, op) => {
      toast.success(WORKSPACE_OP_DONE[op.kind])
      void qc.invalidateQueries({ queryKey: ['admin'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

// ------------------------------------------------------------------
// P8c · KULLANICILAR VE DESTEK TALEPLERİ
// ------------------------------------------------------------------

/** Web /admin/kullanicilar ile aynı: arama + liste (salt okunur). */
export function useAdminUsers(search: string) {
  const q = search.trim()
  return useQuery({
    queryKey: ['admin', 'users', q],
    meta: { persist: false },
    queryFn: () => adminRpc<AdminAccountRow[]>('admin_list_users', { p_search: q || null, p_limit: 200 }),
  })
}

export function useAdminTickets() {
  return useQuery({
    queryKey: ['admin', 'tickets'],
    meta: { persist: false },
    queryFn: async () => {
      const [rows, metrics] = await Promise.all([
        adminRpc<AdminTicketRow[]>('admin_list_tickets', { p_status: null, p_limit: 200 }),
        adminRpc<SupportMetrics>('admin_support_metrics', { p_days: 90 }).catch(() => null),
      ])
      return { rows: rows ?? [], metrics }
    },
  })
}

export function useAdminTicketMessages(ticketId: string | undefined) {
  return useQuery({
    queryKey: ['admin', 'ticket', ticketId],
    enabled: !!ticketId,
    meta: { persist: false },
    queryFn: () => adminRpc<AdminTicketMessage[]>('admin_ticket_messages', { p_ticket_id: ticketId }),
  })
}

/**
 * Yanıt ve kapatma. Yetki RPC'de (reply/close_support_ticket, 060):
 * mesajın "destek ekibi" olduğunu sunucu çağırandan türetir, istemci
 * gönderemez. Yıkıcı değil; biyometrik onay istenmez.
 */
export function useAdminTicketOp(ticketId: string | undefined) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (op: { kind: 'reply'; body: string } | { kind: 'close' }) => {
      if (!ticketId) throw new Error('Talep bulunamadı.')
      if (op.kind === 'reply') {
        // Uzunluk denetimi ortak serviste (web ile aynı).
        const r = await replyTicket(supabase, ticketId, op.body)
        if ('error' in r && r.error) throw new Error(r.error)
      } else {
        const r = await closeTicket(supabase, ticketId)
        if ('error' in r && r.error) throw new Error(r.error)
      }
    },
    onSuccess: (_r, op) => {
      toast.success(op.kind === 'reply' ? 'Yanıt gönderildi.' : 'Talep kapatıldı.')
      void qc.invalidateQueries({ queryKey: ['admin'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

// ------------------------------------------------------------------
// P8d · GELİR, GÜVENLİK, SİSTEM, PARTNERLER
// ------------------------------------------------------------------

const read = <T,>(key: string[], fn: () => Promise<T>) => ({ queryKey: ['admin', ...key], meta: { persist: false }, queryFn: fn })

export const useAdminRevenue = () => useQuery(read(['revenue'], () => adminRpc<Revenue>('admin_revenue')))

export const useAdminSecurity = () =>
  useQuery(
    read(['security'], async () => {
      const [summary, suspicious, events] = await Promise.all([
        adminRpc<AuthSummaryRow[]>('admin_auth_summary', { p_hours: 24 }),
        adminRpc<SuspiciousRow[]>('admin_auth_suspicious', { p_hours: 168, p_limit: 20 }),
        adminRpc<AuthEventRow[]>('admin_auth_events', { p_limit: 30, p_offset: 0, p_event_type: null }),
      ])
      return { summary: summary?.[0] ?? null, suspicious: suspicious ?? [], events: events ?? [] }
    })
  )

export const useAdminSystem = () =>
  useQuery(
    read(['system'], async () => {
      const [system, deletions] = await Promise.all([
        adminRpc<SystemStatus>('admin_system_status'),
        adminRpc<DeletionRow[]>('admin_deletion_queue').catch(() => [] as DeletionRow[]),
      ])
      return { system, deletions: deletions ?? [] }
    })
  )

export const useAdminPartners = () => useQuery(read(['partners'], () => adminRpc<PartnerRow[]>('admin_list_partners')))

/**
 * Bekleyen siparişi elle sonuçlandır (ödendi / başarısız). Para işlemi:
 * ortak şema (gerekçe ≥10) → biyometrik onay → RPC; yönetim kaydı RPC'de.
 */
export function useResolveOrder() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { orderId: string; outcome: 'paid' | 'failed'; reason: string }) => {
      const r = resolveOrderSchema.safeParse(input)
      if (!r.success) throw new Error(r.error.issues[0]?.message ?? 'Girdi geçersiz.')
      if (!(await confirmBiometric('Sipariş işlemini onaylayın'))) throw new Error('İşlem onaylanmadı.')
      const { error } = await supabase.rpc('admin_resolve_order', { p_order_id: r.data.orderId, p_outcome: r.data.outcome, p_reason: r.data.reason })
      if (error) throw new Error(dbErrorToTr(error.message))
    },
    onSuccess: (_r, v) => {
      toast.success(v.outcome === 'paid' ? 'Sipariş ödendi sayıldı.' : 'Sipariş başarısız sayıldı.')
      void qc.invalidateQueries({ queryKey: ['admin'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}
