import { useState } from 'react'
import { Alert, StyleSheet, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'

import { counterLabel } from '@iz/shared/homework-status'
import { formatDateTr } from '@iz/shared/format'
import { organizeStudentHomework } from '@iz/shared/loaders/student-homework'
import { openWebPanel } from '@/features/web-only'
import { GroupCard } from '@/teacher/approval-card'
import { useAddNote, useArchiveStudent, useDeleteNote, usePinNote, useRestoreStudent, useStudentDetail } from '@/teacher/student-queries'
import { ActionItem, ActionRow } from '@/ui/action-row'
import { Card } from '@/ui/card'
import { Metrics } from '@/ui/metrics'
import { toast } from '@/ui/toast'
import { space } from '@/theme/tokens'
import { BatchRow } from '@/ui/batch-row'
import { Button } from '@/ui/button'
import { Chips } from '@/ui/chips'
import { EmptyState } from '@/ui/empty-state'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// ÖĞRENCİ DETAYI (öğretmen) — web /teacher/students/[id] ile aynı kaynaklar.
// Ödev atama ve hesap işlemleri ayrı ekranlarda.
type Tab = 'genel' | 'onay' | 'odev' | 'not'

export default function StudentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const q = useStudentDetail(id)
  const [tab, setTab] = useState<Tab>('genel')
  const [note, setNote] = useState('')
  const addNote = useAddNote()
  const pin = usePinNote()
  const remove = useDeleteNote()
  const archive = useArchiveStudent()
  const restore = useRestoreStudent()
  const d = q.data

  const confirmArchive = (name: string) =>
    Alert.alert(`${name} arşivlensin mi?`, 'Öğrenci aktif listeden çıkar; geçmişi korunur ve arşivden geri alınabilir.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Arşivle',
        style: 'destructive',
        onPress: () =>
          archive.mutate(id!, {
            onSuccess: () => {
              toast.undo('Öğrenci arşivlendi.', () => restore.mutate(id!))
              router.back()
            },
          }),
      },
    ])

  const fb = queryFallback(q, { what: 'Öğrenci bilgileri' })
  if (fb) return <Screen>{fb}</Screen>
  if (!d?.student) {
    return (
      <Screen>
        <EmptyState icon={{ ios: 'person.crop.circle.badge.questionmark', android: 'person_off' }} title="Öğrenci bulunamadı" description="Öğrenci arşivlenmiş ya da başka bir çalışma alanında olabilir." />
      </Screen>
    )
  }
  const hw = organizeStudentHomework(d.homework.batches, d.homework.activeFlowId)
  const sections = [...hw.current.sections, ...hw.past.sections]

  return (
    <Screen>
      <Text variant="heading" accessibilityRole="header">
        {d.student.full_name}
      </Text>
      <Text tone="muted">{[d.student.exam_type, d.student.grade_level].filter(Boolean).join(' · ')}</Text>
      <ActionRow>
        <ActionItem>
          <Button label="Ödev ver" onPress={() => router.push({ pathname: '/odev-ver', params: { id } })} />
        </ActionItem>
        <ActionItem>
          <Button label="Giriş bilgileri" variant="secondary" onPress={() => router.push({ pathname: '/ogrenci-erisim', params: { id } })} />
        </ActionItem>
      </ActionRow>
      <ActionRow>
        <ActionItem>
          <Button label="Düzenle" variant="ghost" onPress={() => router.push({ pathname: '/ogrenci-duzenle', params: { id } })} />
        </ActionItem>
        <ActionItem>
          <Button label="Arşivle" variant="ghost" loading={archive.isPending} onPress={() => confirmArchive(d.student?.full_name ?? 'Öğrenci')} />
        </ActionItem>
      </ActionRow>
      <Chips
        label="Bölüm"
        options={[
          { value: 'genel', label: 'Genel' },
          { value: 'onay', label: `Onay (${d.approvals.reduce((s, g) => s + g.count, 0)})` },
          { value: 'odev', label: 'Ödevler' },
          { value: 'not', label: `Notlar (${d.notes.length})` },
        ]}
        value={tab}
        onChange={v => v && setTab(v)}
      />

      {tab === 'genel' ? (
        <Card style={styles.card}>
          <Text style={{ fontWeight: '600' }}>Bu hafta</Text>
          {d.weekly ? (
            <Metrics
              items={(
                [
                  ['assigned', 'assigned_tests'],
                  ['completed', 'completed_tests'],
                  ['pendingApproval', 'pending_approval_tests'],
                  ['overdue', 'overdue_tests'],
                ] as const
              ).map(([k, col]) => ({ label: counterLabel(k, 'teacher'), value: Number(d.weekly![col] ?? 0) }))}
            />
          ) : (
            <Text variant="small" tone="muted">Bu hafta için çalışma yok.</Text>
          )}
          {hw.subtitle ? <Text variant="small" tone="muted">{hw.subtitle}</Text> : null}
          <Button label="Akademik akış" variant="ghost" onPress={() => router.push({ pathname: '/ogrenci-mufredat', params: { id } })} />
          <Button label="Kitap ata" variant="ghost" onPress={() => router.push({ pathname: '/kitap-ata', params: { id } })} />
          <Button label="Yapay zekâ özeti" variant="ghost" onPress={() => router.push({ pathname: '/ai-ozet', params: { id } })} />
          {/* F5 → v1.1: hedefler ve zaman tüneli web panelinde açılır. */}
          <Button label="Hedefler (web) ↗" variant="ghost" onPress={() => void openWebPanel(`/teacher/students/${id}/goals`)} />
          <Button label="Zaman tüneli (web) ↗" variant="ghost" onPress={() => void openWebPanel(`/teacher/students/${id}/zaman-tuneli`)} />
        </Card>
      ) : null}

      {tab === 'onay'
        ? d.approvals.length === 0
          ? <Text tone="muted">Onay bekleyen çalışma yok.</Text>
          : d.approvals.map(g => <GroupCard key={g.key} group={g} mode="approval" />)
        : null}

      {tab === 'odev'
        ? sections.length === 0
          ? <Text tone="muted">Aktif ödev yok.</Text>
          : sections.flatMap(s =>
              s.items.map(b => (
                <Card key={b.id} style={styles.card}>
                  <BatchRow batch={b} />
                </Card>
              ))
            )
        : null}

      {tab === 'not' ? (
        <View style={styles.block}>
          <TextField label="Yeni not" value={note} onChangeText={setNote} multiline maxLength={2000} placeholder="Görüşmede konuştuklarınız, dikkat edilecekler…" />
          {note.trim() ? (
            <Button label="Notu ekle" loading={addNote.isPending} onPress={() => addNote.mutate({ studentId: id!, text: note, pinned: false }, { onSuccess: () => setNote('') })} />
          ) : null}
          <Text variant="caption" tone="muted">Akademik notlar veliye gösterilmez.</Text>
          {[...d.notes].sort((a, b) => Number(b.pinned) - Number(a.pinned)).map(n => (
            <Card key={n.id} outline={n.pinned ? 'primary' : undefined} style={styles.card}>
              <Text>{n.note_text}</Text>
              <Text variant="caption" tone="muted">
                {formatDateTr(n.created_at)}
                {n.pinned ? ' · sabitlendi' : ''}
              </Text>
              <ActionRow>
                <ActionItem>
                  <Button label={n.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle'} variant="ghost" onPress={() => pin.mutate({ id: n.id, pinned: !n.pinned })} />
                </ActionItem>
                <ActionItem>
                  <Button
                    label="Sil"
                    variant="ghost"
                    onPress={() =>
                      Alert.alert('Not silinsin mi?', 'Bu işlem geri alınamaz.', [
                        { text: 'Vazgeç', style: 'cancel' },
                        { text: 'Sil', style: 'destructive', onPress: () => remove.mutate(n.id) },
                      ])
                    }
                  />
                </ActionItem>
              </ActionRow>
            </Card>
          ))}
        </View>
      ) : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  block: { gap: space[2] },
  row: { flexDirection: 'row', gap: space[2] },
  flex: { flex: 1 },
  card: { padding: space[4], gap: space[2] },
})
