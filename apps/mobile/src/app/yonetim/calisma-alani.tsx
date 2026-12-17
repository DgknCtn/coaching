import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'

import { adminActionLabel } from '@iz/shared/admin/action-schemas'
import { extendByDays, extendByMonths } from '@iz/shared/admin/action-preview'
import { formatDateTr, formatKurusShort } from '@iz/shared/format'
import { useAdminWorkspace, useWorkspaceOp, type WorkspaceOp } from '@/admin/queries'
import { ORDER_LABEL, PLAN_LABEL, ROLE_LABEL, STATUS_LABEL, label } from '@/admin/labels'
import { radius, space, useTheme } from '@/theme/tokens'
import { BackLink } from '@/ui/back-link'
import { Button } from '@/ui/button'
import { StatCard, StatRow } from '@/ui/stat-card'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// ÇALIŞMA ALANI (P8b) — web /admin/calisma-alanlari/[id]'nin cep hâli.
// Öğrenci verisi YOK, yalnız sayılar (RPC'ler öğrenci adı döndürmez).
// İşlemler alanın durumuna göre görünür (web ile aynı): denemede olmayana
// "deneme uzat", kurumsala "lisans ver" yok. Her işlem: önizleme + en az
// 10 karakter gerekçe + biyometrik onay; askıya almada alan adı yazılır.
type Op = 'extend' | 'grant' | 'limit' | 'status' | null
const toInt = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v.trim()) : NaN)

export default function AdminWorkspace() {
  const { c } = useTheme()
  const { id } = useLocalSearchParams<{ id: string }>()
  const q = useAdminWorkspace(id)
  const op = useWorkspaceOp()
  const [open, setOpen] = useState<Op>(null)
  const [days, setDays] = useState('7')
  const [months, setMonths] = useState('1')
  const [students, setStudents] = useState('')
  const [limit, setLimit] = useState('')
  const [reason, setReason] = useState('')
  const [confirm, setConfirm] = useState('')
  const fb = queryFallback(q, { what: 'Çalışma alanı' })
  const d = q.data?.detail
  const w = d?.workspace

  const toggle = (next: Op) => {
    setOpen(open === next ? null : next)
    setReason('')
    setConfirm('')
    if (next === 'grant') setStudents(String(d?.license?.student_count ?? w?.student_limit ?? 10))
    if (next === 'limit') setLimit(String(w?.student_limit ?? w?.active_students ?? ''))
  }
  const run = (body: WorkspaceOp) => op.mutate(body, { onSuccess: () => setOpen(null) })

  const change = (what: string, from: string, to: string) => (
    <Text variant="small">
      {what}: <Text variant="small" tone="muted">{from}</Text> → <Text variant="small" style={{ fontWeight: '600' }}>{to}</Text>
    </Text>
  )
  const reasonField = (
    <TextField label="Gerekçe (yönetim kaydına yazılır)" value={reason} onChangeText={setReason} multiline maxLength={500} placeholder="En az 10 karakter" />
  )

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.background }]} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={q.isRefetching} tintColor={c.primary} onRefresh={() => void q.refetch()} />}
      >
        <BackLink label="Müşteriler" />
        {fb ??
          (!d || !w ? null : (
            <>
              <Text variant="heading" accessibilityRole="header">
                {w.name}
              </Text>
              <Text tone={w.status === 'active' ? 'muted' : 'destructive'}>
                {label(PLAN_LABEL, w.plan)} · {label(STATUS_LABEL, w.status)} · {w.type === 'institution' ? 'Kurum' : 'Bireysel'}
              </Text>
              <Text variant="small" tone="muted">
                Sahip: {d.owner.name ?? '—'}
                {d.owner.email ? ` · ${d.owner.email}` : ''} · açılış {formatDateTr(w.created_at)}
              </Text>

              <StatRow>
                <StatCard label="Aktif öğrenci" value={`${w.active_students}${w.student_limit ? `/${w.student_limit}` : ''}`} />
                <StatCard label="Ödenen" value={formatKurusShort(d.totals.paid_kurus)} hint={d.totals.pending_kurus ? `bekleyen ${formatKurusShort(d.totals.pending_kurus)}` : undefined} />
                <StatCard label="Açık talep" value={String(d.totals.open_tickets)} />
              </StatRow>
              <Text variant="small" tone="muted">
                {w.plan === 'trial' ? `Deneme bitişi: ${formatDateTr(w.trial_ends_at)}` : null}
                {d.license ? `Lisans: ${d.license.student_count} öğrenci, ${formatDateTr(d.license.ends_at)} tarihine kadar` : null}
                {d.partner ? ` · Partner: ${d.partner.name}` : ''}
              </Text>

              <Text style={styles.section}>İşlemler</Text>
              <View style={styles.actions}>
                {w.plan === 'trial' ? <Button label="Denemeyi uzat" variant={open === 'extend' ? 'primary' : 'secondary'} onPress={() => toggle('extend')} /> : null}
                {w.plan !== 'institution' ? <Button label="Lisans ver" variant={open === 'grant' ? 'primary' : 'secondary'} onPress={() => toggle('grant')} /> : null}
                {w.plan !== 'institution' ? <Button label="Öğrenci limiti" variant={open === 'limit' ? 'primary' : 'secondary'} onPress={() => toggle('limit')} /> : null}
                {w.status === 'active' || w.status === 'suspended' ? (
                  <Button
                    label={w.status === 'active' ? 'Askıya al' : 'Yeniden aç'}
                    variant={open === 'status' ? (w.status === 'active' ? 'destructive' : 'primary') : 'secondary'}
                    onPress={() => toggle('status')}
                  />
                ) : null}
              </View>

              {open === 'extend' ? (
                <View style={[styles.card, { borderColor: c.border, backgroundColor: c.card }]}>
                  <Text variant="small" tone="muted">Deneme bitmişse uzatma bugünden sayılır.</Text>
                  <TextField label="Gün (1–30)" value={days} onChangeText={setDays} keyboardType="number-pad" maxLength={2} />
                  {toInt(days) >= 1 && toInt(days) <= 30 ? change('Deneme bitişi', formatDateTr(w.trial_ends_at), formatDateTr(extendByDays(w.trial_ends_at, toInt(days)))) : null}
                  {reasonField}
                  <Button label="Uzat" loading={op.isPending} onPress={() => run({ kind: 'extendTrial', workspaceId: w.id, days, reason })} />
                </View>
              ) : null}

              {open === 'grant' ? (
                <View style={[styles.card, { borderColor: c.border, backgroundColor: c.card }]}>
                  <Text variant="small" tone="muted">Süre mevcut lisansın üstüne eklenir; öğrenci hakkı büyük olan değer olur. Ödeme ve partner hakedişi oluşmaz.</Text>
                  <TextField label="Öğrenci (1–1000)" value={students} onChangeText={setStudents} keyboardType="number-pad" maxLength={4} />
                  <TextField label="Ay (1–24)" value={months} onChangeText={setMonths} keyboardType="number-pad" maxLength={2} />
                  {toInt(months) >= 1 && toInt(students) >= 1 ? (
                    <>
                      {change('Lisans bitişi', formatDateTr(d.license?.ends_at ?? null), formatDateTr(extendByMonths(d.license?.ends_at ?? null, toInt(months))))}
                      {change('Öğrenci hakkı', String(d.license?.student_count ?? w.student_limit ?? '—'), String(Math.max(toInt(students), d.license?.student_count ?? 0)))}
                    </>
                  ) : null}
                  {reasonField}
                  <Button label="Lisans ver" loading={op.isPending} onPress={() => run({ kind: 'grantLicense', workspaceId: w.id, studentCount: students, months, reason })} />
                </View>
              ) : null}

              {open === 'limit' ? (
                <View style={[styles.card, { borderColor: c.border, backgroundColor: c.card }]}>
                  <Text variant="small" tone="muted">Mevcut {w.active_students} aktif öğrencinin altına düşürülemez.</Text>
                  <TextField label="Yeni limit" value={limit} onChangeText={setLimit} keyboardType="number-pad" maxLength={5} />
                  {Number.isFinite(toInt(limit)) ? change('Öğrenci limiti', String(w.student_limit ?? '—'), String(toInt(limit))) : null}
                  {reasonField}
                  <Button label="Değiştir" loading={op.isPending} onPress={() => run({ kind: 'studentLimit', workspaceId: w.id, limit, reason })} />
                </View>
              ) : null}

              {open === 'status' ? (
                <View style={[styles.card, { borderColor: w.status === 'active' ? c.destructive : c.border, backgroundColor: c.card }]}>
                  <Text variant="small">
                    {w.status === 'active'
                      ? 'Öğretmen, öğrenci ve veliler için tüm okuma ve yazma hemen kapanır. Veri silinmez; yeniden açılabilir.'
                      : 'Erişim hemen açılır. Deneme ya da plan süresi dolmuşsa erişim yine süre nedeniyle kapalı kalır.'}
                  </Text>
                  {w.status === 'active' ? (
                    <TextField label={`Onay için alan adını yazın: ${w.name}`} value={confirm} onChangeText={setConfirm} autoCorrect={false} />
                  ) : null}
                  {reasonField}
                  <Button
                    label={w.status === 'active' ? 'Askıya al' : 'Yeniden aç'}
                    variant={w.status === 'active' ? 'destructive' : 'primary'}
                    loading={op.isPending}
                    disabled={w.status === 'active' && confirm.trim() !== w.name.trim()}
                    onPress={() => run({ kind: 'setStatus', workspaceId: w.id, status: w.status === 'active' ? 'suspended' : 'active', reason })}
                  />
                </View>
              ) : null}

              {q.data?.activity?.teachers.length ? (
                <>
                  <Text style={styles.section}>Öğretmenler</Text>
                  {q.data.activity.teachers.map(t => (
                    <Text key={`${t.email}-${t.role}`} variant="small">
                      {t.name ?? '—'} · {label(ROLE_LABEL, t.role)} · son giriş {t.last_login_at ? formatDateTr(t.last_login_at) : 'yok'}
                    </Text>
                  ))}
                </>
              ) : null}

              {d.orders.length ? (
                <>
                  <Text style={styles.section}>Siparişler</Text>
                  {d.orders.slice(0, 5).map(o => (
                    <Text key={o.id} variant="small">
                      {formatDateTr(o.created_at)} · {o.student_count} öğrenci, {o.months} ay · {formatKurusShort(o.gross_kurus)} · {label(ORDER_LABEL, o.status) === o.status ? 'Ödeme tamamlanmadı' : label(ORDER_LABEL, o.status)}
                    </Text>
                  ))}
                </>
              ) : null}

              <Text style={styles.section}>Son yönetim işlemleri</Text>
              {q.data?.actions.length ? (
                q.data.actions.map(a => (
                  <View key={a.id} style={styles.log}>
                    <Text variant="small" style={{ fontWeight: '600' }}>
                      {adminActionLabel(a.action)} · {formatDateTr(a.created_at)}
                    </Text>
                    <Text variant="small" tone="muted">
                      {a.actor_name ?? '—'}: {a.reason}
                    </Text>
                  </View>
                ))
              ) : (
                <Text variant="small" tone="muted">Kayıt yok.</Text>
              )}
            </>
          ))}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space[5], gap: space[3] },
  section: { fontWeight: '600', marginTop: space[2] },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[3] },
  log: { gap: 2 },
})
