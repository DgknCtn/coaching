import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'
import { useTeacher } from './use-teacher'

// Yapay zekâ özeti — Gateway anahtarı sunucuda; özet ve onay sunucu ucundan
// (/api/mobile/ai/summary, web ile aynı çekirdek). Sonuç önbelleğe yazılmaz.

export function useAiConsent() {
  const t = useTeacher()
  return useQuery({
    queryKey: ['teacher', 'ai-consent', t?.profileId],
    enabled: !!t,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('ai_consent_at').eq('id', t!.profileId).maybeSingle()
      if (error) throw error
      return Boolean((data as { ai_consent_at: string | null } | null)?.ai_consent_at)
    },
  })
}

export function useAcceptAiConsent() {
  const t = useTeacher()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const r = await api<{ ok: true }>('/api/mobile/ai/summary', { auth: true, body: { op: 'consent', workspaceId: t!.workspaceId } })
      if (!r.ok) throw new Error(r.error)
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['teacher', 'ai-consent'] }),
    onError: (e: Error) => toast.error(e.message),
  })
}

export function useAiSummary() {
  const t = useTeacher()
  return useMutation({
    mutationFn: async (v: { studentId: string; kind: 'coach' | 'parent' }) => {
      const r = await api<{ text: string; remaining: number }>('/api/mobile/ai/summary', {
        auth: true,
        body: { op: 'summary', workspaceId: t!.workspaceId, studentId: v.studentId, kind: v.kind },
      })
      if (!r.ok) throw new Error(r.error)
      return r.data
    },
    onError: (e: Error) => toast.error(e.message),
  })
}
