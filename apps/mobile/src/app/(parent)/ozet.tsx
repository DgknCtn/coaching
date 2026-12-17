import { View } from 'react-native'

import { batchStateLabel, counterLabel, deriveBatchState } from '@iz/shared/homework-status'
import { formatDateTr } from '@iz/shared/format'
import { formatNet } from '@iz/shared/mistakes/net'
import { REASON_LABEL } from '@iz/shared/mistakes/reasons'
import { parentStatusBanner } from '@iz/shared/parent-status'
import { ParentScreen } from '@/parent/parent-screen'
import { Metric, metricRow, ParentSection } from '@/parent/section'
import { useParentStudent } from '@/parent/queries'
import { space, useTheme } from '@/theme/tokens'
import { Text } from '@/ui/text'
import { WelcomeCard } from '@/features/first-run'
import { NotificationPrompt } from '@/features/notification-prompt'
import { queryFallback } from '@/ui/query-fallback'

// VELİ ÖZETİ — web /parent ile aynı veri ve aynı ilke: panel yalnız
// görüntülemedir; sorgusu düşen bölüm "alınamadı" der, boş görünmez.
function Overview({ studentId }: { studentId: string }) {
  const { c } = useTheme()
  const q = useParentStudent(studentId)
  const d = q.data
  const fb = queryFallback(q, { what: 'Özet' })
  if (fb) return fb
  if (!d) return <Text tone="muted">Bilgiler alınamadı. Aşağı çekerek yenileyin.</Text>

  const banner = parentStatusBanner(d.batchSummary, d.bookProgress.ok ? d.bookProgress.data.length : null)
  return (
    <View style={{ gap: space[3] }}>
      <WelcomeCard name={null} body="Çocuğunuzun haftalık ödevleri, kitap ilerlemesi ve ders ödemeleri burada. Burada yalnız izlersiniz; değişiklik yapılmaz." />
      <NotificationPrompt message="Öğretmen ödemenizi kaydettiğinde bildirim almak ister misiniz?" />
      {banner.kind === 'unknown' ? (
        <ParentSection title="Ödev durumu şu an alınamadı" description="Gecikmiş çalışma olup olmadığı şu an gösterilemiyor. Bu, gecikme olmadığı anlamına gelmez." />
      ) : banner.kind === 'overdue' ? (
        <View style={{ borderLeftWidth: 4, borderLeftColor: c.warning, paddingLeft: space[3], gap: 2 }}>
          <Text style={{ fontWeight: '600' }}>{banner.count} gecikmiş ödev grubu</Text>
          <Text variant="small" tone="muted">
            {d.teacherName
              ? `Teslim tarihi geçmiş çalışmalar var. ${d.teacherName} ile iletişime geçebilirsiniz.`
              : 'Teslim tarihi geçmiş çalışmalar var. Öğretmenle iletişime geçebilirsiniz.'}
          </Text>
        </View>
      ) : banner.kind === 'noOverdue' ? (
        <View style={{ borderLeftWidth: 4, borderLeftColor: c.success, paddingLeft: space[3], gap: 2 }}>
          <Text style={{ fontWeight: '600' }}>Gecikmiş çalışma görünmüyor</Text>
          <Text variant="small" tone="muted">
            {banner.open > 0 ? `${banner.open} çalışma zamanında devam ediyor.` : 'Bekleyen çalışma yok.'}
          </Text>
        </View>
      ) : null}

      <ParentSection title="Bu hafta" unavailable={!d.weekly.ok}>
        {d.weekly.ok && d.weekly.data ? (
          <View style={metricRow}>
            <Metric label={counterLabel('assigned', 'parent')} value={Number(d.weekly.data.assigned_tests ?? 0)} />
            <Metric label={counterLabel('completed', 'parent')} value={Number(d.weekly.data.completed_tests ?? 0)} />
            <Metric label={counterLabel('pending', 'parent')} value={Number(d.weekly.data.pending_tests ?? 0)} />
            <Metric label={counterLabel('pendingApproval', 'parent')} value={Number(d.weekly.data.pending_approval_tests ?? 0)} />
            <Metric label={counterLabel('overdue', 'parent')} value={Number(d.weekly.data.overdue_tests ?? 0)} />
          </View>
        ) : (
          <Text variant="small" tone="muted">Bu hafta için çalışma yok.</Text>
        )}
      </ParentSection>

      <ParentSection title="Son ödevler" unavailable={!d.batches.ok}>
        {d.batches.ok && d.batches.data.length === 0 ? <Text variant="small" tone="muted">Henüz ödev yok.</Text> : null}
        {d.batches.ok
          ? d.batches.data.map(b => {
              const state = deriveBatchState({
                dueDate: b.due_date as string | null,
                items: ((b.homework_items ?? []) as { status: string; rejected_at: string | null }[]),
              })
              return (
                <View key={b.id as string} style={{ gap: 2, paddingVertical: space[1] }}>
                  <Text>{b.title as string}</Text>
                  <Text variant="caption" tone="muted">
                    {batchStateLabel(state, 'parent')}
                    {b.due_date ? ` · teslim ${formatDateTr(b.due_date as string)}` : ''}
                  </Text>
                </View>
              )
            })
          : null}
      </ParentSection>

      {d.notebook ? (
        <ParentSection title="Soru çözümü ve hata defteri" description="Son 7 gün">
          <Text variant="small">
            {d.notebook.questions_7d} soru · net {formatNet(d.notebook.net_7d)} · {d.notebook.active_days_7d} aktif gün
          </Text>
          <Text variant="small" tone="muted">
            {d.notebook.in_review} tekrarda · {d.notebook.learned} öğrenildi
            {d.notebook.top_reason ? ` · en sık neden: ${REASON_LABEL[d.notebook.top_reason]}` : ''}
          </Text>
        </ParentSection>
      ) : null}
    </View>
  )
}

export default function ParentOverview() {
  return <ParentScreen title="Veli Paneli">{child => <Overview studentId={child.id} />}</ParentScreen>
}
