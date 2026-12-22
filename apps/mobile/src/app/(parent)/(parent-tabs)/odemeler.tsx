import { useState } from 'react'
import { View } from 'react-native'

import { monthPaymentLabel, type MonthPaymentState } from '@iz/shared/finance'
import { ParentScreen } from '@/parent/parent-screen'
import { ParentSection } from '@/parent/section'
import { currentMonthLabel, useLinkedStudents, useParentStudent, usePaymentNotice } from '@/parent/queries'
import { space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// VELİ · DERSLER VE ÖDEMELER — web /parent "{ay} dersleri" bölümü.
// Bu, öğretmene yapılan GERÇEK ders ücretinin takibidir; uygulama içi satın
// alma değildir (Apple 3.1.3(e)). "Ödeme yaptım" yalnız öğretmene bildirim
// gönderir; ödeme uygulamadan yapılmaz.
const SESSION_STATUS_LABEL: Record<string, string> = {
  planlandi: 'Planlandı',
  yapildi: 'Yapıldı',
  iptal: 'İptal edildi',
  yapilmadi: 'Yapılmadı',
}
const moment = (iso: string) =>
  new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

function Payments({ studentId }: { studentId: string }) {
  const { c } = useTheme()
  const links = useLinkedStudents()
  const q = useParentStudent(studentId)
  const notice = usePaymentNotice(links.data)
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const d = q.data
  const fb = queryFallback(q, { what: 'Ders ve ödeme bilgileri' })
  if (fb) return fb
  if (!d || d.monthCounts === null || !d.sessions.ok) return <ParentSection title={`${currentMonthLabel()} dersleri`} unavailable />
  if (d.monthCounts.planned === 0) return <ParentSection title={`${currentMonthLabel()} dersleri`} description="Bu ay planlanmış ders yok." />
  const label = monthPaymentLabel(d.paymentState as MonthPaymentState, 'parent')

  return (
    <ParentSection title={`${currentMonthLabel()} dersleri`} description={`${d.monthCounts.done} / ${d.monthCounts.planned} hizmet yapıldı.`}>
      {label ? (
        <View style={{ gap: space[2] }}>
          <Text style={{ fontWeight: '600', color: d.paymentState === 'paid' ? c.success : c.warning }}>{label}</Text>
          {d.paymentState !== 'paid' ? (
            d.hasOpenNotice ? (
              <Text variant="small" tone="muted">
                Ödeme bildiriminiz öğretmene iletildi, onay bekleniyor.
              </Text>
            ) : open ? (
              <View style={{ gap: space[2] }}>
                <Text variant="small" tone="muted">
                  {currentMonthLabel()} ödemesi için öğretmene bildirim gönderilecek. Öğretmen onaylayınca kayda geçer.
                </Text>
                <TextField label="Not (isteğe bağlı)" value={note} onChangeText={setNote} maxLength={500} placeholder="ör. Havale ile gönderdim" />
                <Button label="Bildirimi gönder" loading={notice.isPending} onPress={() => notice.mutate({ studentId, note }, { onSuccess: () => setOpen(false) })} />
                <Button label="Vazgeç" variant="ghost" onPress={() => setOpen(false)} />
              </View>
            ) : (
              <Button label="Ödeme yaptım" variant="secondary" onPress={() => setOpen(true)} />
            )
          ) : null}
        </View>
      ) : null}
      {d.sessions.data.map(s => {
        const planned = s.planned_at as string
        const actual = ((s.actual_at ?? s.current_planned_at) as string | null) ?? null
        const moved = actual && new Date(actual).getTime() !== new Date(planned).getTime()
        const service = d.serviceLabelByServiceId[s.service_id as string]
        return (
          <View key={s.id as string} style={{ flexDirection: 'row', gap: space[2], alignItems: 'center', paddingVertical: space[1] }}>
            <Text variant="small" style={{ flex: 1 }}>
              {moved ? `${moment(planned)} → ${moment(actual!)}` : moment(planned)}
              {service ? ` · ${service}` : ''}
              {s.duration_minutes != null ? ` · ${s.duration_minutes} dk` : ''}
            </Text>
            <Text variant="caption" style={{ fontWeight: '600', color: s.status === 'yapildi' ? c.success : s.status === 'planlandi' ? c.mutedForeground : c.warning }}>
              {SESSION_STATUS_LABEL[s.status as string] ?? (s.status as string)}
            </Text>
          </View>
        )
      })}
    </ParentSection>
  )
}

export default function ParentPayments() {
  return <ParentScreen title="Dersler ve ödemeler">{child => <Payments studentId={child.id} />}</ParentScreen>
}
