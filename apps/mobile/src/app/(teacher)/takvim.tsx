import { useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { isoWeekKey, shiftWeek, weekLabel } from '@iz/shared/iso-week'
import { localDateString } from '@iz/shared/homework-status'
import type { WeekSession } from '@iz/shared/services/teacher-sessions'
import { useSessionOutcome, useWeekSessions } from '@/teacher/session-queries'
import { MIN_TOUCH, radius, space, useTheme, type Palette } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { EmptyState } from '@/ui/empty-state'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'

// TAKVİM — haftanın görüşmeleri ve sonuç işleme (web /teacher/gorusmeler ile
// aynı kaynak ve aynı sonuç RPC'si; @iz/shared/services/teacher-sessions).
// Tarih değişikliği, telafi ve tahsilat web ekranında.
const STATUS: Record<string, { label: string; tone: keyof Palette }> = {
  planlandi: { label: 'Planlandı', tone: 'mutedForeground' },
  yapildi: { label: 'Yapıldı', tone: 'success' },
  yapilmadi: { label: 'Yapılmadı', tone: 'warning' },
  iptal: { label: 'İptal edildi', tone: 'warning' },
}
const time = (iso: string) => new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
const dayTitle = (date: string) =>
  new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${date}T12:00:00Z`))

function SessionRow({ s }: { s: WeekSession }) {
  const { c } = useTheme()
  const outcome = useSessionOutcome()
  const [open, setOpen] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const st = STATUS[s.status] ?? STATUS.planlandi
  const set = (status: 'yapildi' | 'yapilmadi' | 'iptal', r?: string) =>
    outcome.mutate({ studentId: s.studentId, sessionId: s.id, status, reason: r }, { onSuccess: () => { setOpen(false); setCancelling(false) } })

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(o => !o)} style={styles.row}>
        <Text style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>{time(s.at)}</Text>
        <View style={styles.flex}>
          <Text>{s.studentName}</Text>
          <Text variant="caption" tone="muted">
            {s.kind === 'ders' ? 'Ders' : 'Koçluk'}
            {s.durationMinutes ? ` · ${s.durationMinutes} dk` : ''}
          </Text>
        </View>
        <Text variant="caption" style={{ color: c[st.tone], fontWeight: '600' }}>
          {st.label}
        </Text>
      </Pressable>
      {open ? (
        cancelling ? (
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
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button label="Yapıldı" loading={outcome.isPending} disabled={s.status === 'yapildi'} onPress={() => set('yapildi')} />
            </View>
            <View style={styles.flex}>
              <Button label="Yapılmadı" variant="secondary" disabled={outcome.isPending || s.status === 'yapilmadi'} onPress={() => set('yapilmadi')} />
            </View>
            <View style={styles.flex}>
              <Button label="İptal" variant="ghost" disabled={outcome.isPending || s.status === 'iptal'} onPress={() => setCancelling(true)} />
            </View>
          </View>
        )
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
