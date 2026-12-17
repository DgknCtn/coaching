import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { formatDateTr } from '@iz/shared/format'
import { useAuth } from '@/auth/session'
import { supabase } from '@/lib/supabase'
import { radius, space, useTheme } from '@/theme/tokens'
import { BackLink } from '@/ui/back-link'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { toast } from '@/ui/toast'
import { useTone } from '@/i18n/tone'

// HESABIMI SİL — öğrenci, veli ve sahip olmayan öğretmen (Apple 5.1.1(v),
// Play hesap silme; migration 172). Talep 30 gün bekler, bu sürede iptal
// edilebilir; sonra silme yürütülür. Sahip, çalışma alanı silme talebini
// Daha › Hesap ve veri'den açar.
const CONFIRM = 'SİL'

const WHAT: Record<string, string> = {
  student:
    'Öğrenci kaydın ve ona bağlı bütün verin silinir: ödevler, Haftam, Hata Defteri ve fotoğrafları, soru kayıtları. Öğretmenin talebini görür; 30 gün içinde iptal edilebilir.',
  parent: 'Veli hesabınız ve bu çalışma alanındaki üyeliğiniz silinir. Çocuğunuzun öğrenci kaydı ve verisi silinmez; onun için öğretmeninizle görüşün.',
  teacher: 'Hesabınız ve bu çalışma alanındaki üyeliğiniz silinir. Çalışma alanının ve öğrencilerin verisi silinmez; o karar çalışma alanının sahibine aittir.',
}

export function DeleteAccountScreen() {
  const { c } = useTheme()
  const { state } = useAuth()
  const qc = useQueryClient()
  const [confirm, setConfirm] = useState('')
  const [reason, setReason] = useState('')
  const signedIn = state.status === 'signedIn' && state.access.kind === 'ok' ? state : null
  const profileId = signedIn?.profile.id
  const workspaceId = signedIn?.access.kind === 'ok' ? signedIn.access.workspaceId : undefined
  const area = signedIn?.access.kind === 'ok' ? signedIn.access.area : null

  const pending = useQuery({
    queryKey: ['own-deletion', profileId, workspaceId],
    enabled: !!profileId && !!workspaceId,
    meta: { persist: false },
    queryFn: async () => {
      const { data, error } = await supabase
        .from('deletion_requests')
        .select('id, execute_after')
        .eq('requested_by_profile_id', profileId!)
        .eq('workspace_id', workspaceId!)
        .in('scope', ['student', 'member'])
        .eq('status', 'pending')
        .maybeSingle()
      if (error) throw error
      return data as { id: string; execute_after: string } | null
    },
  })
  const t = useTone()
  const done = () => void qc.invalidateQueries({ queryKey: ['own-deletion'] })
  const request = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('request_own_account_deletion', { p_workspace_id: workspaceId, p_reason: reason || null })
      if (error) throw new Error(t('Talep açılamadı; tekrar deneyin.', 'Talep açılamadı; tekrar dene.'))
    },
    onSuccess: () => {
      toast.success(t('Silme talebiniz alındı.', 'Silme talebin alındı.'))
      done()
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const cancel = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('cancel_own_account_deletion', { p_request_id: id })
      if (error) throw new Error(t('Talep iptal edilemedi; tekrar deneyin.', 'Talep iptal edilemedi; tekrar dene.'))
    },
    onSuccess: () => {
      toast.success('Silme talebi iptal edildi.')
      done()
    },
    onError: (e: Error) => toast.error(e.message),
  })

  return (
    <Screen>
      <BackLink />
      <Text variant="heading" accessibilityRole="header">
        Hesabımı sil
      </Text>
      <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
        <Text style={{ fontWeight: '600' }}>Ne silinir</Text>
        <Text variant="small">{WHAT[area ?? 'teacher']}</Text>
        <Text variant="small">{t('Talep açıldıktan 30 gün sonra silme yürütülür. Bu sürede talebi buradan iptal edebilirsiniz; iptal edince hiçbir veri kaybolmaz.', 'Talep açıldıktan 30 gün sonra silme yürütülür. Bu sürede talebi buradan iptal edebilirsin; iptal edince hiçbir veri kaybolmaz.')}</Text>
        <Text variant="caption" tone="muted">
          Denetim kayıtları, hukuki yükümlülükler nedeniyle kişisel veri içermeyecek şekilde anonimleştirilerek saklanabilir.
        </Text>
      </View>
      {pending.isPending ? (
        <Text tone="muted">Yükleniyor…</Text>
      ) : pending.data ? (
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.destructive }]}>
          <Text style={{ fontWeight: '600', color: c.destructive }}>{t('Silme talebiniz açık', 'Silme talebin açık')}</Text>
          <Text variant="small">{formatDateTr(pending.data.execute_after)} tarihinden önce silme yapılmaz.</Text>
          <Button label="Talebi iptal et" variant="secondary" loading={cancel.isPending} onPress={() => cancel.mutate(pending.data!.id)} />
        </View>
      ) : (
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <TextField label={`Onaylamak için ${CONFIRM} yazın`} value={confirm} onChangeText={setConfirm} autoCapitalize="characters" autoCorrect={false} />
          <TextField label="Gerekçe (isteğe bağlı)" value={reason} onChangeText={setReason} maxLength={1000} multiline />
          <Button
            label="Silme talebi oluştur"
            variant="destructive"
            disabled={confirm.trim().toLocaleUpperCase('tr-TR') !== CONFIRM}
            loading={request.isPending}
            onPress={() => request.mutate()}
          />
        </View>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({ card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[2] } })
