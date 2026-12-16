import { useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'

import { formatDateTr } from '@iz/shared/format'
import { STATUS_LABEL, type StudentStatus } from '@iz/shared/student-status'
import { filterStudents, type StudentView } from '@/teacher/student-filter'
import { useRestoreStudent, useTeacherStudents } from '@/teacher/student-queries'
import { MIN_TOUCH, radius, space, useTheme, type Palette } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Chips } from '@/ui/chips'
import { EmptyState } from '@/ui/empty-state'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'

// ÖĞRENCİLER — web /teacher/students ile aynı kaynak ve aynı durum hesabı
// (@iz/shared/loaders/teacher-students). Türkçe sıralama ve arama (tr).
const TONE: Record<StudentStatus, keyof Palette> = {
  yolunda: 'success',
  takip_et: 'warning',
  geride: 'warning',
  mudahale: 'destructive',
}

export default function Students() {
  const { c } = useTheme()
  // ?hedef=odev → satıra dokunmak doğrudan Ödev ver'i açar (Bugün → Ödev ver → öğrenci: 3 dokunuş).
  const { hedef } = useLocalSearchParams<{ hedef?: string }>()
  const pickForHomework = hedef === 'odev'
  const q = useTeacherStudents()
  const restore = useRestoreStudent()
  const [search, setSearch] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const [view, setView] = useState<StudentView>('active')
  const [status, setStatus] = useState<StudentStatus | null>(null)
  const [exam, setExam] = useState<string | null>(null)
  const f = useMemo(() => filterStudents(q.data, { search, tag, status, exam, view }), [q.data, search, tag, status, exam, view])
  const rows = f.rows
  const filtered = !!(search || tag || status || exam)

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.background }]} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={q.isRefetching} tintColor={c.primary} onRefresh={() => void q.refetch()} />}
      >
        <Text variant="heading" accessibilityRole="header">
          {pickForHomework ? 'Ödev için öğrenci seçin' : 'Öğrenciler'}
        </Text>
        {!pickForHomework ? <Button label="Öğrenci ekle" variant="secondary" onPress={() => router.push('/ogrenci-duzenle')} /> : null}
        <TextField label="Ara" value={search} onChangeText={setSearch} placeholder="Öğrenci adı" autoCorrect={false} />
        {!pickForHomework && q.data?.archived.length ? (
          <Chips
            label="Liste"
            options={[
              { value: 'active', label: `Aktif (${q.data.rows.length})` },
              { value: 'archived', label: `Arşiv (${q.data.archived.length})` },
            ]}
            value={view}
            onChange={v => v && setView(v)}
          />
        ) : null}
        {view === 'active' ? (
          <>
            <Chips label="Durum" options={f.statusOptions} value={status} allowClear onChange={setStatus} />
            {f.examOptions.length > 1 ? <Chips label="Hazırlık programı" options={f.examOptions} value={exam} allowClear onChange={setExam} /> : null}
            {q.data?.tags.length ? (
              <Chips label="Etiket" options={q.data.tags.map(t => ({ value: t.id, label: t.name }))} value={tag} allowClear onChange={setTag} />
            ) : null}
          </>
        ) : null}

        {q.isError ? (
          <View style={styles.block}>
            <EmptyState icon={{ ios: 'wifi.exclamationmark', android: 'wifi_off' }} title="Öğrenciler yüklenemedi" description="İnternet bağlantınızı kontrol edip tekrar deneyin." />
            <Button label="Tekrar dene" onPress={() => void q.refetch()} />
          </View>
        ) : q.isPending ? (
          <Text tone="muted">Yükleniyor…</Text>
        ) : view === 'archived' ? (
          f.archived.length === 0 ? (
            <EmptyState icon={{ ios: 'archivebox', android: 'inventory_2' }} title={search ? 'Eşleşen öğrenci yok' : 'Arşiv boş'} description="Arşivlenen öğrenciler burada listelenir." />
          ) : (
            f.archived.map(a => (
              <View key={a.id} style={[styles.card, styles.head, { backgroundColor: c.card, borderColor: c.border }]}>
                <View style={styles.flex}>
                  <Text style={{ fontWeight: '600' }}>{a.fullName}</Text>
                  <Text variant="small" tone="muted">
                    {[a.detail, a.archivedAt ? `Arşiv: ${formatDateTr(a.archivedAt)}` : null].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Button
                  label="Geri al"
                  variant="secondary"
                  accessibilityLabel={`${a.fullName} arşivden çıkar`}
                  loading={restore.isPending && restore.variables === a.id}
                  onPress={() => restore.mutate(a.id)}
                />
              </View>
            ))
          )
        ) : rows.length === 0 ? (
          <EmptyState
            icon={{ ios: 'person.2', android: 'group' }}
            title={filtered ? 'Eşleşen öğrenci yok' : 'Henüz öğrenciniz yok'}
            description={filtered ? 'Aramayı ya da filtreleri değiştirin.' : 'İlk öğrencinizi "Öğrenci ekle" ile ekleyin.'}
          />
        ) : (
          rows.map(r => (
            <Pressable
              key={r.student_id}
              accessibilityRole="link"
              accessibilityLabel={`${r.student_full_name}, ${STATUS_LABEL[r.status]}`}
              onPress={() => router.push({ pathname: pickForHomework ? '/odev-ver' : '/ogrenci', params: { id: r.student_id } })}
              style={({ pressed }) => [styles.card, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.85 : 1 }]}
            >
              <View style={styles.head}>
                <View style={styles.flex}>
                  <Text style={{ fontWeight: '600' }}>{r.student_full_name}</Text>
                  <Text variant="small" tone="muted">
                    {[r.exam_type, r.grade_level, ...r.tags.map(t => t.name)].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Text variant="caption" style={{ color: c[TONE[r.status]], fontWeight: '600' }}>
                  {STATUS_LABEL[r.status]}
                </Text>
              </View>
              <Text variant="small" tone="muted">
                Bu hafta {r.weeklySubmitted}/{r.weeklyTotal} teslim
                {r.overdue ? ` · ${r.overdue} geciken` : ''}
                {r.completion !== null ? ` · %${r.completion} ilerleme` : ''}
              </Text>
            </Pressable>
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
  card: { minHeight: MIN_TOUCH, borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[1] },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space[2] },
  flex: { flex: 1 },
})
