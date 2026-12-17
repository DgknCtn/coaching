import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'
import { useTeacher } from './use-teacher'

// Öğrenci/veli giriş hesapları (tek giriş: kullanıcı adı + PIN) ve süresi
// dolmamış eski davetler. Okuma RLS altında doğrudan;
// yazma PIN sırrı ve servis anahtarı gerektirdiği için sunucu ucundan
// (/api/mobile/member-logins, web ile aynı çekirdek).

export type MemberLoginRow = {
  profile_id: string
  role: 'student' | 'parent'
  full_name: string
  has_code: boolean
  username: string | null
  active: boolean | null
  locked: boolean | null
}

export function useStudentAccess(studentId: string | undefined) {
  const t = useTeacher()
  return useQuery({
    queryKey: ['teacher', 'access', studentId],
    enabled: !!t && !!studentId,
    meta: { persist: false },
    queryFn: async () => {
      const [logins, requests, consent, invites] = await Promise.all([
        supabase.rpc('student_member_logins', { p_student_id: studentId }),
        supabase.rpc('pending_pin_reset_requests'),
        supabase.from('students').select('guardian_consent_at').eq('id', studentId!).maybeSingle(),
        supabase
          .from('invitations')
          .select('id, role, invited_email, expires_at, status')
          .eq('student_id', studentId!)
          .eq('workspace_id', t!.workspaceId)
          .eq('status', 'pending')
          // Yalnız süresi dolmamış ESKİ davetler (yeni davet oluşturulmuyor).
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false }),
      ])
      if (logins.error) throw logins.error
      return {
        rows: (logins.data ?? []) as MemberLoginRow[],
        requested: new Set(((requests.data ?? []) as { profile_id: string }[]).map(r => r.profile_id)),
        consentGiven: Boolean((consent.data as { guardian_consent_at: string | null } | null)?.guardian_consent_at),
        invites: (invites.data ?? []) as { id: string; role: string; invited_email: string | null; expires_at: string }[],
      }
    },
  })
}

export type Issued = { username: string; pin: string; created: boolean; name: string }

export function useAccessOp() {
  const t = useTeacher()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: Record<string, unknown>) => {
      const r = await api<Record<string, unknown>>('/api/mobile/member-logins', { body: { ...body, workspaceId: t!.workspaceId }, auth: true })
      if (!r.ok) throw new Error(r.error)
      return r.data
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['teacher', 'access'] }),
    onError: (e: Error) => toast.error(e.message),
  })
}
