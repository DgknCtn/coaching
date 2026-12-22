import { useEffect, useMemo, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { FlashList } from '@shopify/flash-list'
import { router, useLocalSearchParams, useNavigation } from 'expo-router'

import { formatDateTr } from '@iz/shared/format'
import { STATUS_LABEL, type StudentStatus } from '@iz/shared/student-status'
import type { TeacherStudentRow } from '@iz/shared/loaders/teacher-students'
import { filterStudents, type StudentView } from '@/teacher/student-filter'
import { useRestoreStudent, useTeacherStudents } from '@/teacher/student-queries'
import { MIN_TOUCH, radius, space, useTheme, type Palette } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Chips } from '@/ui/chips'
import { EmptyState } from '@/ui/empty-state'
import { PullToRefresh } from '@/ui/pull-to-refresh'
import { ScreenRoot } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// ÖĞRENCİLER — web /teacher/students ile aynı kaynak ve aynı durum hesabı
// (@iz/shared/loaders/teacher-students). Türkçe sıralama ve arama (tr).
const TONE: Record<StudentStatus, keyof Palette> = {
  yolunda: 'success',
  takip_et: 'warning',
  geride: 'warning',
  mudahale: 'destructive',
  onay_bekliyor: 'info',
  plan_yok: 'mutedForeground',
}

export default function Students() {
  // ?hedef=odev → satıra dokunmak doğrudan Ödev ver'i açar (Bugün → Ödev ver → öğrenci: 3 dokunuş).
  const { hedef } = useLocalSearchParams<{ hedef?: string }>()
  const pickForHomework = hedef === 'odev'
  // Seçme modu tek seferlik: sekme parametreyi saklar, temizlenmezse
  // Öğrenciler sekmesi hep "Ödev için öğrenci seçin" olarak kalıyordu
  // ("Öğrenci ekle" kayboluyordu; simülatörde görüldü). Vazgeç, sekmeye
  // dokunmak ya da öğrenci seçmek modu kapatır.
  const exitPick = () => router.setParams({ hedef: undefined })
  const navigation = useNavigation()
  useEffect(() => {
    if (!pickForHomework) return
    // `router.setParams` odaktaki ekrana yazar; dokunuş ise henüz başka
    // sekmedeyken gelir.
    return navigation.addListener('tabPress' as never, () => navigation.setParams({ hedef: undefined } as never))
  }, [navigation, pickForHomework])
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

  // FlashList (P10b, plan §14): 500 öğrencide bile yalnız görünen satırlar
  // çizilir. Başlık bir ELEMAN olarak verilir (bileşen değil): arama kutusu
  // her tuşta yeniden kurulup odağını kaybetmez.
  const header = (
    <View style={styles.header}>
      <Text variant="heading" accessibilityRole="header">
        {pickForHomework ? 'Ödev için öğrenci seçin' : 'Öğrenciler'}
      </Text>
      {pickForHomework ? (
        <Button label="Vazgeç" variant="ghost" onPress={exitPick} />
      ) : (
        <Button label="Öğrenci ekle" variant="secondary" onPress={() => router.push('/ogrenci-duzenle')} />
      )}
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
    </View>
  )

  const fb = queryFallback(q, { what: 'Öğrenciler' })
  const empty = (
    <View>
      {fb ? (
        fb
      ) : view === 'archived' ? (
    <EmptyState icon={{ ios: 'archivebox', android: 'inventory_2' }} title={search ? 'Eşleşen öğrenci yok' : 'Arşiv boş'} description="Arşivlenen öğrenciler burada listelenir." />
  ) : (
    <EmptyState
      icon={{ ios: 'person.2', android: 'group' }}
      title={filtered ? 'Eşleşen öğrenci yok' : 'Henüz öğrenciniz yok'}
      description={filtered ? 'Aramayı ya da filtreleri değiştirin.' : 'İlk öğrencinizi "Öğrenci ekle" ile ekleyin.'}
    />
      )}
    </View>
  )
  const open = (id: string) => {
    if (pickForHomework) exitPick()
    router.push({ pathname: pickForHomework ? '/odev-ver' : '/ogrenci', params: { id } })
  }

  return (
    <ScreenRoot>
      {view === 'archived' ? (
        <FlashList
          contentInsetAdjustmentBehavior="automatic"
          data={fb ? [] : f.archived}
          keyExtractor={a => a.id}
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          ItemSeparatorComponent={Gap}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={<PullToRefresh onRefresh={() => q.refetch()} />}
          renderItem={({ item: a }) => (
            <ArchivedRow a={a} busy={restore.isPending && restore.variables === a.id} onRestore={() => restore.mutate(a.id)} />
          )}
        />
      ) : (
        <FlashList
          contentInsetAdjustmentBehavior="automatic"
          data={fb ? [] : rows}
          keyExtractor={r => r.student_id}
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          ItemSeparatorComponent={Gap}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={<PullToRefresh onRefresh={() => q.refetch()} />}
          renderItem={({ item: r }) => <StudentRow r={r} onPress={() => open(r.student_id)} />}
        />
      )}
    </ScreenRoot>
  )
}

const Gap = () => <View style={{ height: space[3] }} />

function StudentRow({ r, onPress }: { r: TeacherStudentRow; onPress: () => void }) {
  const { c } = useTheme()
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${r.student_full_name}, ${STATUS_LABEL[r.status]}`}
      onPress={onPress}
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
  )
}

function ArchivedRow({ a, busy, onRestore }: { a: { id: string; fullName: string; detail: string; archivedAt: string | null }; busy: boolean; onRestore: () => void }) {
  const { c } = useTheme()
  return (
    <View style={[styles.card, styles.head, { backgroundColor: c.card, borderColor: c.border }]}>
      <View style={styles.flex}>
        <Text style={{ fontWeight: '600' }}>{a.fullName}</Text>
        <Text variant="small" tone="muted">
          {[a.detail, a.archivedAt ? `Arşiv: ${formatDateTr(a.archivedAt)}` : null].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <Button label="Geri al" variant="secondary" accessibilityLabel={`${a.fullName} arşivden çıkar`} loading={busy} onPress={onRestore} />
    </View>
  )
}

const styles = StyleSheet.create({
  content: { padding: space[5] },
  header: { gap: space[3], paddingBottom: space[3] },
  card: { minHeight: MIN_TOUCH, borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[1] },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space[2] },
  flex: { flex: 1 },
})
