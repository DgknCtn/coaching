import { useState } from 'react'
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'

import { isoWeekKey, shiftWeek, weekLabel } from '@iz/shared/iso-week'
import { localDateString } from '@iz/shared/homework-status'
import { formatSessionLong } from '@iz/shared/service-structure'
import type { WeekSession } from '@iz/shared/services/teacher-sessions'
import { useDeleteAdhoc, useMoveFlowDue, useReschedule, useSessionOutcome, useWeekSessions, type FlowDueProposal } from '@/teacher/session-queries'
import { isoToWall, wallToIso } from '@/teacher/when'
import { WhenPicker } from '@/teacher/when-picker'
import { MIN_TOUCH, radius, space, useTheme, type Palette } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { EmptyState } from '@/ui/empty-state'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { ActionItem, ActionRow } from '@/ui/action-row'

// TAKVİM — haftanın görüşmeleri ve sonuç işleme (web /teacher/gorusmeler ile
// aynı kaynak ve aynı sonuç RPC'si; @iz/shared/services/teacher-sessions).
// Tarih değişikliği ve takvim dışı ders de burada (ortak servis); telafi
// ve tahsilat web ekranında.
const STATUS: Record<string, { label: string; tone: keyof Palette }> = {
  planlandi: { label: 'Planlandı', tone: 'mutedForeground' },
  yapildi: { label: 'Yapıldı', tone: 'success' },
  yapilmadi: { label: 'Yapılmadı', tone: 'warning' },
  iptal: { label: 'İptal edildi', tone: 'warning' },
}
const clock = (iso: string) => new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
const dayTitle = (date: string) =>
  new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${date}T12:00:00Z`))

/**
 * Taşımadan sonra: ana temassa akış teslimi SORULUR (R7/05 kabul #11),
 * özel teslimse yalnız hatırlatılır; kendiliğinden hiçbir şey taşınmaz.
 */
function askFlowDue(move: FlowDueProposal, onYes: (flowId: string, dueAtIso: string) => void) {
  if (move?.kind === 'locked') {
    Alert.alert('Haftanın son teslimi değişmedi', `Son teslim özel seçilmiş (${formatSessionLong(move.currentDueAt)}); bu değişiklik onu etkilemedi.`)
  } else if (move?.kind === 'ask') {
    Alert.alert(
      'Son teslim de taşınsın mı?',
      `Ana temas taşındı. Aktif Haftalık Akış'ın son teslimi:\n\nŞu an: ${formatSessionLong(move.currentDueAt)}\nYeni: ${formatSessionLong(move.proposedDueAt)}`,
      [
        { text: 'Taşıma', style: 'cancel' },
        { text: 'Taşı', onPress: () => onYes(move.flowId, move.proposedDueAt) },
      ]
    )
  }
}

function SessionRow({ s }: { s: WeekSession }) {
  const { c } = useTheme()
  const outcome = useSessionOutcome()
  const reschedule = useReschedule()
  const moveDue = useMoveFlowDue()
  const removeAdhoc = useDeleteAdhoc()
  const [open, setOpen] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [moving, setMoving] = useState(false)
  const [reason, setReason] = useState('')
  const [day, setDay] = useState<string | null>(null)
  const [time, setTime] = useState('')
  const [planNote, setPlanNote] = useState('')
  const canMove = s.status === 'planlandi'
  const canDelete = s.status === 'planlandi' && s.source !== 'takvim'
  const startMove = () => {
    const w = isoToWall(s.at)
    setDay(w.day)
    setTime(w.time)
    setPlanNote('')
    setMoving(true)
  }
  const newIso = day ? wallToIso(day, time) : null
  const saveMove = () => {
    if (!newIso) return
    reschedule.mutate(
      { studentId: s.studentId, sessionId: s.id, newAtIso: newIso, note: planNote },
      {
        onSuccess: r => {
          setMoving(false)
          setOpen(false)
          if (r.success) askFlowDue(r.moveDue, (flowId, dueAtIso) => moveDue.mutate({ studentId: s.studentId, flowId, dueAtIso }))
        },
      }
    )
  }
  const confirmDelete = () =>
    Alert.alert('Oturum silinsin mi?', 'Yalnız elle eklenmiş ve sonuçlanmamış oturum silinir.', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Sil', style: 'destructive', onPress: () => removeAdhoc.mutate({ studentId: s.studentId, sessionId: s.id }) },
    ])
  const st = STATUS[s.status] ?? STATUS.planlandi
  const set = (status: 'yapildi' | 'yapilmadi' | 'iptal', r?: string) =>
    outcome.mutate({ studentId: s.studentId, sessionId: s.id, status, reason: r }, { onSuccess: () => { setOpen(false); setCancelling(false) } })

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(o => !o)} style={styles.row}>
        <Text style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>{clock(s.at)}</Text>
        <View style={styles.flex}>
          <Text>{s.studentName}</Text>
          <Text variant="caption" tone="muted">
            {s.kind === 'ders' ? 'Ders' : 'Koçluk'}
            {s.isExtra ? ' · Ek ders' : s.source === 'telafi' ? ' · Telafi' : ''}
            {s.durationMinutes ? ` · ${s.durationMinutes} dk` : ''}
          </Text>
        </View>
        <Text variant="caption" style={{ color: c[st.tone], fontWeight: '600' }}>
          {st.label}
        </Text>
      </Pressable>
      {open ? (
        moving ? (
          <View style={styles.block}>
            <WhenPicker day={day} time={time} onDay={setDay} onTime={setTime} back={0} />
            <TextField label="Not (isteğe bağlı)" value={planNote} onChangeText={setPlanNote} maxLength={500} />
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button label="Vazgeç" variant="ghost" onPress={() => setMoving(false)} />
              </View>
              <View style={styles.flex}>
                <Button label="Kaydet" disabled={!newIso} loading={reschedule.isPending} onPress={saveMove} />
              </View>
            </View>
          </View>
        ) : cancelling ? (
          <View style={styles.block}>
            <TextField label="İptal nedeni (isteğe bağlı)" value={reason} onChangeText={setReason} maxLength={300} />
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button label="Vazgeç" variant="ghost" onPress={() => setCancelling(false)} />
              </View>
              <View style={styles.flex}>
                <Button label="İptal et" variant="secondary" loading={outcome.isPending} onPress={() => set('iptal', reason || undefined)} />
              </View>
            </View>
          </View>
        ) : (
          <ActionRow>
            <ActionItem>
              <Button label="Yapıldı" loading={outcome.isPending} disabled={s.status === 'yapildi'} onPress={() => set('yapildi')} />
            </ActionItem>
            <ActionItem>
              <Button label="Yapılmadı" variant="secondary" disabled={outcome.isPending || s.status === 'yapilmadi'} onPress={() => set('yapilmadi')} />
            </ActionItem>
            <ActionItem>
              <Button label="İptal" variant="ghost" disabled={outcome.isPending || s.status === 'iptal'} onPress={() => setCancelling(true)} />
            </ActionItem>
          </ActionRow>
        )
      ) : null}
      {open && !moving && !cancelling && (canMove || canDelete) ? (
        <View style={styles.row}>
          {canMove ? (
            <View style={styles.flex}>
              <Button label="Tarihi değiştir" variant="ghost" onPress={startMove} />
            </View>
          ) : null}
          {canDelete ? (
            <View style={styles.flex}>
              <Button label="Sil" variant="ghost" loading={removeAdhoc.isPending} onPress={confirmDelete} />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}

export default function Calendar() {
  const { c } = useTheme()
  const [week, setWeek] = useState(isoWeekKey(new Date()))
  const q = useWeekSessions(week)
  const byDay = new Map<string, WeekSession[]>()
  for (const s of q.data ?? []) {
    const d = localDateString(new Date(s.at))
    byDay.set(d, [...(byDay.get(d) ?? []), s])
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.background }]} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={q.isRefetching} tintColor={c.primary} onRefresh={() => void q.refetch()} />}
      >
        <Text variant="heading" accessibilityRole="header">
          Görüşmeler
        </Text>
        <Button label="Ders ekle" variant="secondary" onPress={() => router.push('/ders-ekle')} />
        <View style={styles.row}>
          <Pressable accessibilityRole="button" accessibilityLabel="Önceki hafta" onPress={() => setWeek(w => shiftWeek(w, -1))} style={styles.nav} hitSlop={8}>
            <Text tone="primary" variant="lead">‹</Text>
          </Pressable>
          <Text style={[styles.flex, { textAlign: 'center', fontWeight: '600' }]}>{weekLabel(week)}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Sonraki hafta" onPress={() => setWeek(w => shiftWeek(w, 1))} style={styles.nav} hitSlop={8}>
            <Text tone="primary" variant="lead">›</Text>
          </Pressable>
        </View>
        {q.isError ? (
          <View style={styles.block}>
            <EmptyState icon={{ ios: 'wifi.exclamationmark', android: 'wifi_off' }} title="Görüşmeler yüklenemedi" description="İnternet bağlantınızı kontrol edip tekrar deneyin." />
            <Button label="Tekrar dene" onPress={() => void q.refetch()} />
          </View>
        ) : q.isPending ? (
          <Text tone="muted">Yükleniyor…</Text>
        ) : byDay.size === 0 ? (
          <EmptyState icon={{ ios: 'calendar', android: 'calendar_month' }} title="Bu hafta görüşme yok" description="Öğrencilere hizmet tanımladığınızda görüşmeler burada görünür." />
        ) : (
          [...byDay.entries()].map(([day, list]) => (
            <View key={day} style={styles.block}>
              <Text tone="muted" style={{ fontWeight: '600' }}>
                {dayTitle(day)}
              </Text>
              {list.map(s => (
                <SessionRow key={s.id} s={s} />
              ))}
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space[5], gap: space[3], flexGrow: 1 },
  block: { gap: space[2] },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space[3], gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  flex: { flex: 1 },
  nav: { minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
})
