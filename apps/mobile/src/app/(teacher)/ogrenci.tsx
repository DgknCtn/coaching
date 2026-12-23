import { TERMS } from '@iz/shared/terms'
import { useState } from 'react'
import { Alert, Linking, StyleSheet, View } from 'react-native'
import { router, useLocalSearchParams, type Href } from 'expo-router'

import { counterLabel, todayDateString } from '@iz/shared/homework-status'
import { organizeStudentHomework } from '@iz/shared/loaders/student-homework'
import { waLink } from '@iz/shared/wa-link'
import { weekLine } from '@iz/shared/week-day'
import { openWebPanel } from '@/features/web-only'
import { GroupCard } from '@/teacher/approval-card'
import { ParentNotes } from '@/teacher/parent-notes'
import { useArchiveStudent, useRestoreStudent, useStudentDetail } from '@/teacher/student-queries'
import { StudentNotes } from '@/teacher/student-notes'
import { StudyTime } from '@/teacher/study-time'
import { space } from '@/theme/tokens'
import { Avatar } from '@/ui/avatar'
import { BatchRow } from '@/ui/batch-row'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { EmptyState } from '@/ui/empty-state'
import { IconButton } from '@/ui/icon-button'
import { ListGroup } from '@/ui/list-group'
import { ListRow } from '@/ui/list-row'
import { Metrics } from '@/ui/metrics'
import { ProgressBar } from '@/ui/progress'
import { queryFallback } from '@/ui/query-fallback'
import { Screen } from '@/ui/screen'
import { SegmentedControl } from '@/ui/segmented-control'
import { Sheet } from '@/ui/sheet'
import { Text } from '@/ui/text'
import { toast } from '@/ui/toast'
import { WeekTrail } from '@/ui/week-trail'

// ÖĞRENCİ SAYFASI (docs/mobil-ux-plan.md §6.1) — web /teacher/students/[id]
// ile aynı kaynaklar. Tek ana iş "Ödev ver"; seyrek işler "…" menüsünde.
type Tab = 'hafta' | 'odev' | 'kitap' | 'not'

export default function StudentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const q = useStudentDetail(id)
  const [tab, setTab] = useState<Tab>('hafta')
  const [menu, setMenu] = useState(false)
  const archive = useArchiveStudent()
  const restore = useRestoreStudent()
  const d = q.data

  const fb = queryFallback(q, { what: 'Öğrenci bilgileri' })
  if (fb) return <Screen>{fb}</Screen>
  if (!d?.student) {
    return (
      <Screen>
        <EmptyState icon={{ ios: 'person.crop.circle.badge.questionmark', android: 'person_off' }} title="Öğrenci bulunamadı" description="Öğrenci arşivlenmiş ya da başka bir çalışma alanında olabilir." />
      </Screen>
    )
  }
  const { student } = d
  const hw = organizeStudentHomework(d.homework.batches, d.homework.activeFlowId)
  const batches = [...hw.current.sections, ...hw.past.sections].flatMap(s => s.items)
  const own = waLink(student.phone)
  const chat = own ?? waLink(student.guardian_phone)
  const about = [student.exam_type, student.grade_level].filter(Boolean).join(' · ')

  const confirmArchive = () =>
    Alert.alert(`${student.full_name} arşivlensin mi?`, 'Öğrenci aktif listeden çıkar; geçmişi korunur ve arşivden geri alınabilir.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Arşivle',
        style: 'destructive',
        onPress: () => {
          setMenu(false)
          archive.mutate(id!, {
            onSuccess: () => {
              toast.undo('Öğrenci arşivlendi.', () => restore.mutate(id!))
              router.back()
            },
          })
        },
      },
    ])
  const go = (title: string, pathname: string) => (
    <ListRow
      title={title}
      onPress={() => {
        setMenu(false)
        router.push({ pathname, params: { id } } as Href)
      }}
    />
  )
  const web = (title: string, path: string) => <ListRow role="link" arrow="out" title={title} onPress={() => void openWebPanel(`/teacher/students/${id}/${path}`)} />

  return (
    <Screen>
      <View style={styles.row}>
        <Avatar name={student.full_name} size={56} />
        <View style={styles.flex}>
          <Text variant="heading" accessibilityRole="header">
            {student.full_name}
          </Text>
          {about ? <Text tone="muted">{about}</Text> : null}
        </View>
        <IconButton icon={{ ios: 'ellipsis', android: 'more_horiz' }} label="Diğer işlemler" onPress={() => setMenu(true)} />
      </View>
      {d.week ? <WeekTrail days={d.week.trail} today={todayDateString()} /> : null}
      <View style={styles.row}>
        <View style={styles.main}>
          <Button label="Ödev ver" onPress={() => router.push({ pathname: '/odev-ver', params: { id } })} />
        </View>
        {chat ? (
          <IconButton
            filled
            icon={{ ios: 'message', android: 'chat' }}
            label={own ? "WhatsApp'tan yaz" : "Velisine WhatsApp'tan yaz"}
            onPress={() => void Linking.openURL(chat).catch(() => toast.error('WhatsApp açılamadı.'))}
          />
        ) : null}
      </View>
      <SegmentedControl
        label="Bölüm"
        options={[
          { value: 'hafta', label: 'Hafta' },
          { value: 'odev', label: 'Ödevler' },
          { value: 'kitap', label: 'Kitaplar' },
          { value: 'not', label: 'Notlar' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'hafta' ? (
        <>
          {d.week ? <Text>{weekLine(d.week)}</Text> : <Text tone="muted">Bu hafta için ödev yok.</Text>}
          {d.approvals.length ? (
            <View style={styles.block}>
              <Text variant="title" accessibilityRole="header">
                Onayınızı bekliyor
              </Text>
              {d.approvals.map(g => (
                <GroupCard key={g.key} group={g} mode="approval" />
              ))}
            </View>
          ) : null}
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
          ) : null}
          <StudyTime report={d.focus} />
        </>
      ) : null}

      {tab === 'odev' ? (
        batches.length === 0 ? (
          <Text tone="muted">Aktif ödev yok.</Text>
        ) : (
          batches.map(b => (
            <Card key={b.id} style={styles.card}>
              <BatchRow batch={b} />
            </Card>
          ))
        )
      ) : null}

      {tab === 'kitap' ? (
        <>
          {d.books.length === 0 ? (
            <Text tone="muted">Atanmış kitap yok.</Text>
          ) : (
            <ListGroup>
              {d.books.map(b => {
                const pct = Math.round(Number(b.completion_percentage ?? 0))
                return (
                  <View key={b.book_id} style={styles.book}>
                    <View style={styles.row}>
                      <Text style={[styles.flex, styles.bold]}>{b.book_title}</Text>
                      <Text style={styles.percent}>%{pct}</Text>
                    </View>
                    {b.subject ? (
                      <Text variant="small" tone="muted">
                        {b.subject}
                      </Text>
                    ) : null}
                    <ProgressBar value={pct / 100} label={`${b.book_title}, yüzde ${pct}`} />
                  </View>
                )
              })}
            </ListGroup>
          )}
          <Button label="Kitap ata" variant="secondary" onPress={() => router.push({ pathname: '/kitap-ata', params: { id } })} />
        </>
      ) : null}

      {tab === 'not' ? (
        <>
          <StudentNotes studentId={id!} notes={d.notes} />
          <ParentNotes studentId={id!} />
        </>
      ) : null}

      <Sheet visible={menu} onClose={() => setMenu(false)} title={student.full_name}>
        <ListGroup>
          {go('Giriş bilgileri', '/ogrenci-erisim')}
          {go('Bilgileri düzenle', '/ogrenci-duzenle')}
          {go(TERMS.topicFlow, '/ogrenci-mufredat')}
          {go('Yapay zekâ özeti', '/ai-ozet')}
        </ListGroup>
        <ListGroup title="Web panelinde">
          {web('Hedefler', 'goals')}
          {web('Zaman tüneli', 'zaman-tuneli')}
        </ListGroup>
        <ListGroup>
          <ListRow title="Arşivle" tone="destructive" arrow={null} onPress={confirmArchive} />
        </ListGroup>
      </Sheet>
    </Screen>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  flex: { flex: 1 },
  main: { flex: 1 },
  bold: { fontWeight: '600' },
  percent: { fontWeight: '600', fontVariant: ['tabular-nums'] },
  block: { gap: space[2] },
  card: { padding: space[4], gap: space[2] },
  book: { gap: space[2], padding: space[4] },
})
