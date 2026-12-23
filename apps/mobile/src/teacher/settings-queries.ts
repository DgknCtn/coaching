import { loadOwnContact } from '@iz/shared/services/teacher-contact'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import * as svc from '@iz/shared/services/teacher-settings'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'
import { useTeacher } from './use-teacher'

// Ayarlar, dönemler, destek ve veri silme — web ile AYNI servis
// (@iz/shared/services/teacher-settings). Okuma RLS altında doğrudan.

function useCtx(): svc.Ctx | null {
  const t = useTeacher()
  return t ? { workspaceId: t.workspaceId, profileId: t.profileId, role: t.role } : null
}

export function useSettings() {
  const ctx = useCtx()
  return useQuery({
    queryKey: ['teacher', 'settings', ctx?.profileId],
    enabled: !!ctx,
    queryFn: async () => {
      const [p, w, del, contact] = await Promise.all([
        supabase.from('profiles').select('full_name, email, email_notifications').eq('id', ctx!.profileId).maybeSingle(),
        supabase.from('workspaces').select('name').eq('id', ctx!.workspaceId).maybeSingle(),
        supabase
          .from('deletion_requests')
          .select('id, execute_after, requested_by_name')
          .eq('workspace_id', ctx!.workspaceId)
          .eq('scope', 'workspace')
          .eq('status', 'pending')
          .maybeSingle(),
        loadOwnContact(supabase, ctx!),
      ])
      if (p.error) throw p.error
      return {
        // null: 201 uygulanmamış; ayar çizilmez.
        parentPhone: contact?.phone ?? null,
        fullName: (p.data?.full_name as string | null) ?? '',
        email: (p.data?.email as string | null) ?? '',
        emailNotifications: Boolean(p.data?.email_notifications),
        workspaceName: (w.data?.name as string | null) ?? '',
        pendingDeletion: (del.data as { id: string; execute_after: string; requested_by_name: string | null } | null) ?? null,
      }
    },
  })
}

export function useTerms() {
  const ctx = useCtx()
  return useQuery({
    queryKey: ['teacher', 'terms', ctx?.workspaceId],
    enabled: !!ctx,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('academic_terms')
        .select('id, name, start_date, end_date, status')
        .eq('workspace_id', ctx!.workspaceId)
        .neq('status', 'archived')
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as { id: string; name: string; start_date: string | null; end_date: string | null; status: string }[]
    },
  })
}

export function useTickets() {
  const ctx = useCtx()
  return useQuery({
    queryKey: ['teacher', 'tickets', ctx?.workspaceId],
    enabled: !!ctx,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('support_tickets')
        .select('id, subject, category, status, last_message_at, created_at')
        .eq('workspace_id', ctx!.workspaceId)
        .order('last_message_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as { id: string; subject: string; category: string; status: string; last_message_at: string | null; created_at: string }[]
    },
  })
}

export function useTicket(id: string | undefined) {
  return useQuery({
    queryKey: ['teacher', 'ticket', id],
    enabled: !!id,
    queryFn: async () => {
      const [t, m] = await Promise.all([
        supabase.from('support_tickets').select('id, subject, category, status, created_at').eq('id', id!).maybeSingle(),
        supabase.from('support_messages').select('id, author_name, body, is_staff, created_at').eq('ticket_id', id!).order('created_at'),
      ])
      if (t.error) throw t.error
      return {
        ticket: t.data as { id: string; subject: string; status: string } | null,
        messages: (m.data ?? []) as { id: string; author_name: string | null; body: string; is_staff: boolean; created_at: string }[],
      }
    },
  })
}

/** Ortak yazma kancası: hata toast, başarıda ilgili sorgular yenilenir. */
export function useSettingsOp<V, R extends { error?: string }>(run: (ctx: svc.Ctx, v: V) => Promise<R>, success?: string) {
  const ctx = useCtx()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: V) => {
      if (!ctx) throw new Error('Çalışma alanı yüklenemedi.')
      const r = await run(ctx, v)
      if (r.error) throw new Error(r.error)
      return r
    },
    onSuccess: () => {
      void Haptics.selectionAsync()
      if (success) toast.success(success)
      void qc.invalidateQueries({ queryKey: ['teacher'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

export { svc, supabase }
