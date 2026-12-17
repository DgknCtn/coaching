import { useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { formatDateTr } from '@iz/shared/format'
import { svc, supabase, useSettings, useSettingsOp } from '@/teacher/settings-queries'
import { useTeacher } from '@/teacher/use-teacher'
import { radius, space, useTheme } from '@/theme/tokens'
import { BackLink } from '@/ui/back-link'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// HESAP VE VERİ — uygulama içi hesap silme (Apple 5.1.1(v), Play hesap
// silme). Web /teacher/ayarlar/veri ile aynı akış: talep açılır, 30 gün
// bekler, bu sürede iptal edilebilir; sonra silme yürütülür. Talebi yalnız
// çalışma alanının sahibi açabilir.
export default function AccountData() {
  const { c } = useTheme()
  const t = useTeacher()
  const q = useSettings()
  const [confirm, setConfirm] = useState('')
  const [reason, setReason] = useState('')
  const request = useSettingsOp((ctx, r: string) => svc.requestWorkspaceDeletion(supabase, ctx, r), 'Silme talebiniz alındı.')
  const cancel = useSettingsOp((_ctx, id: string) => svc.cancelDeletion(supabase, id), 'Silme talebi iptal edildi.')
  const d = q.data

  return (
    <Screen>
      <BackLink label="Daha" />
      <Text variant="heading" accessibilityRole="header">
        Hesap ve veri
      </Text>
      {queryFallback(q, { what: 'Hesap bilgileri' })}
      <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
        <Text style={{ fontWeight: '600' }}>Nasıl işliyor</Text>
        <Text variant="small">1. Talebinizi açarsınız. Bu anda hiçbir veri silinmez.</Text>
        <Text variant="small">2. 30 günlük bekleme penceresi başlar. Talebi istediğiniz an iptal edebilirsiniz.</Text>
        <Text variant="small">3. Pencere dolduktan sonra silme yürütülür ve size bildirilir.</Text>
        <Text variant="caption" tone="muted">
          Denetim kayıtları, hukuki yükümlülükler nedeniyle kişisel veri içermeyecek şekilde anonimleştirilerek saklanabilir.
        </Text>
      </View>

      {t?.role !== 'owner' ? (
        <Text tone="muted">Çalışma alanının silinmesini yalnız sahibi talep edebilir.</Text>
      ) : !d ? (
        <Text tone="muted">Yükleniyor…</Text>
      ) : d.pendingDeletion ? (
        <View style={[styles.card, { borderColor: c.destructive, backgroundColor: c.card }]}>
          <Text style={{ fontWeight: '600', color: c.destructive }}>Silme talebi açık</Text>
          <Text variant="small">
            {formatDateTr(d.pendingDeletion.execute_after)} tarihinden önce silme yapılmaz. Bu tarihe kadar talebi iptal edebilirsiniz; ettiğinizde hiçbir veri kaybolmaz.
            {d.pendingDeletion.requested_by_name ? ` Talebi ${d.pendingDeletion.requested_by_name} açtı.` : ''}
          </Text>
          <Button label="Talebi iptal et" variant="secondary" loading={cancel.isPending} onPress={() => cancel.mutate(d.pendingDeletion!.id)} />
        </View>
      ) : (
        <View style={[styles.card, { borderColor: c.border, backgroundColor: c.card }]}>
          <Text style={{ fontWeight: '600' }}>Çalışma alanını ve hesabı sil</Text>
          <Text variant="small" tone="muted">
            Öğrenciler, ödevler, kitap atamaları, destek yazışmaları ve finans kayıtları dahil bütün verinin silinmesi için talep açar.
          </Text>
          <TextField label="Onaylamak için çalışma alanının adını yazın" value={confirm} onChangeText={setConfirm} placeholder={d.workspaceName} autoCorrect={false} />
          <TextField label="Gerekçe (isteğe bağlı)" value={reason} onChangeText={setReason} maxLength={1000} multiline />
          <Button
            label="Silme talebi oluştur"
            variant="destructive"
            disabled={confirm.trim() !== d.workspaceName.trim() || !d.workspaceName}
            loading={request.isPending}
            onPress={() => request.mutate(reason)}
          />
        </View>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({ card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[2] } })
