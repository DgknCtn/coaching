import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as WebBrowser from 'expo-web-browser'
import { api } from '@/lib/api'
import { SITE_URL } from '@/lib/env'
import { toast } from '@/ui/toast'
import { useTeacher } from './use-teacher'

// GOOGLE TAKVİM — bağlantı sistem tarayıcısında (gömülü WebView yasak);
// kimlik kısa ömürlü biletle, sonuç şifreli ve kullanıcıya bağlı
// (apps/web/lib/calendar/core.ts). Google anahtarı cihaza gelmez.

type Status = {
  configured: boolean
  connection: { email: string | null; status: string; lastSyncedAt: string | null; lastError: string | null } | null
}

const FAIL: Record<string, string> = {
  iptal: 'Google izni verilmedi.',
  izin_eksik: 'Takvim izni kutusu işaretlenmedi; tekrar deneyin ve takvim iznini verin.',
  anahtar_yok: 'Google kalıcı izin vermedi; tekrar deneyin.',
  yapilandirilmadi: 'Google Calendar henüz yapılandırılmadı.',
}

export function useCalendarStatus() {
  const t = useTeacher()
  return useQuery({
    queryKey: ['teacher', 'calendar', t?.workspaceId],
    enabled: !!t,
    meta: { persist: false },
    queryFn: async () => {
      const r = await api<Status>('/api/mobile/calendar', { auth: true, body: { op: 'status', workspaceId: t!.workspaceId } })
      if (!r.ok) throw new Error(r.error)
      return r.data
    },
  })
}

function useCalendarOp<V>(run: (workspaceId: string, v: V) => Promise<string | null>, success: string) {
  const t = useTeacher()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: V) => {
      const error = await run(t!.workspaceId, v)
      if (error) throw new Error(error)
    },
    onSuccess: () => {
      toast.success(success)
      void qc.invalidateQueries({ queryKey: ['teacher', 'calendar'] })
    },
    onError: (e: Error) => {
      if (e.message !== 'vazgecildi') toast.error(e.message)
    },
  })
}

const call = async (workspaceId: string, op: string, extra: object = {}) => {
  const r = await api<{ ok?: boolean; ticket?: string }>('/api/mobile/calendar', { auth: true, body: { op, workspaceId, ...extra } })
  return r
}

export const useConnectCalendar = () =>
  useCalendarOp(async (workspaceId, _v: null) => {
    const ticket = await call(workspaceId, 'ticket')
    if (!ticket.ok || !ticket.data.ticket) return ticket.ok ? 'Bağlantı başlatılamadı.' : ticket.error
    const res = await WebBrowser.openAuthSessionAsync(
      `${SITE_URL}/api/google/calendar/connect?ticket=${encodeURIComponent(ticket.data.ticket)}`,
      'iz://calendar'
    )
    if (res.type !== 'success') return 'vazgecildi'
    const url = new URL(res.url)
    const failure = url.searchParams.get('e')
    if (failure) return FAIL[failure] ?? 'Google Takvim bağlanamadı; tekrar deneyin.'
    const result = url.searchParams.get('r')
    if (!result) return 'Google Takvim bağlanamadı; tekrar deneyin.'
    const done = await call(workspaceId, 'complete', { result })
    return done.ok ? null : done.error
  }, 'Google Takvim bağlandı.')

export const useSyncCalendar = () =>
  useCalendarOp(async (workspaceId, _v: null) => {
    const r = await call(workspaceId, 'sync')
    return r.ok ? null : r.error
  }, 'Takvim eşitlendi.')

export const useDisconnectCalendar = () =>
  useCalendarOp(async (workspaceId, _v: null) => {
    const r = await call(workspaceId, 'disconnect')
    return r.ok ? null : r.error
  }, 'Google Takvim bağlantısı kaldırıldı.')
