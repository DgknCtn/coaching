import { StyleSheet, View } from 'react-native'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useAuth } from '@/auth/session'
import { supabase } from '@/lib/supabase'
import { radius, space, useTheme } from '@/theme/tokens'
import { Chips } from '@/ui/chips'
import { Text } from '@/ui/text'
import { toast } from '@/ui/toast'
import { useTone } from '@/i18n/tone'

// SESSİZ SAAT (migration 197). Satır yoksa 22:00–08:00. Seçim sınırlı:
// başlangıç 20–23, bitiş 06–10 — gece bütünüyle açık bırakılamaz.
export const QUIET_DEFAULT = { start: 22, end: 8 }
const STARTS = [20, 21, 22, 23]
const ENDS = [6, 7, 8, 9, 10]
const hh = (h: number) => `${String(h).padStart(2, '0')}:00`

export function QuietHours() {
  const { c } = useTheme()
  const { state } = useAuth()
  const qc = useQueryClient()
  const profileId = state.status === 'signedIn' ? state.profile.id : null
  const t = useTone()
  const key = ['quiet-hours', profileId]

  const q = useQuery({
    queryKey: key,
    enabled: !!profileId,
    meta: { persist: false },
    queryFn: async () => {
      const { data, error } = await supabase.from('notification_settings').select('quiet_start, quiet_end').eq('profile_id', profileId!).maybeSingle()
      if (error) throw error
      return data ? { start: data.quiet_start as number, end: data.quiet_end as number } : QUIET_DEFAULT
    },
  })
  const save = useMutation({
    mutationFn: async (v: { start: number; end: number }) => {
      const { error } = await supabase
        .from('notification_settings')
        .upsert({ profile_id: profileId, quiet_start: v.start, quiet_end: v.end, updated_at: new Date().toISOString() })
      if (error) throw new Error(t('Sessiz saat kaydedilemedi; tekrar deneyin.', 'Sessiz saat kaydedilemedi; tekrar dene.'))
      return v
    },
    // Yolda olan ilk yükleme iptal edilir: yoksa ayar yüklenmeden yapılan
    // seçim, geç dönen eski değerle ekranda ezilirdi (kayıt doğru, ekran yanlış).
    onMutate: async v => {
      await qc.cancelQueries({ queryKey: key })
      qc.setQueryData(key, v)
    },
    onSuccess: v => toast.success(`Sessiz saat ${hh(v.start)}–${hh(v.end)}.`),
    onError: (e: Error) => {
      toast.error(e.message)
      void qc.invalidateQueries({ queryKey: key })
    },
  })
  const w = q.data ?? QUIET_DEFAULT

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={{ fontWeight: '600' }} accessibilityRole="header">
        Sessiz saat
      </Text>
      <Text variant="small" tone="muted">
        {hh(w.start)} ile {hh(w.end)} arasında bildirim gelmez; o arada olanlar sabah gelir. Uygulamadaki bildirim listesi her zaman güncel kalır.
      </Text>
      <Chips
        label="Başlangıç"
        options={STARTS.map(h => ({ value: String(h), label: hh(h) }))}
        value={String(w.start)}
        onChange={v => v && save.mutate({ start: Number(v), end: w.end })}
      />
      <Chips
        label="Bitiş"
        options={ENDS.map(h => ({ value: String(h), label: hh(h) }))}
        value={String(w.end)}
        onChange={v => v && save.mutate({ start: w.start, end: Number(v) })}
      />
    </View>
  )
}

const styles = StyleSheet.create({ card: { borderWidth: 1, borderRadius: radius.lg, padding: space[4], gap: space[3] } })
