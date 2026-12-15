import { useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'

import { STATUS_LABEL, type StudentStatus } from '@iz/shared/student-status'
import { useTeacherStudents } from '@/teacher/student-queries'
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
  const q = useTeacherStudents()
  const [search, setSearch] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const rows = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase('tr')
    return (q.data?.rows ?? [])
      .filter(r => !needle || r.student_full_name.toLocaleLowerCase('tr').includes(needle))
      .filter(r => !tag || r.tags.some(t => t.id === tag))
      .sort((a, b) => a.student_full_name.localeCompare(b.student_full_name, 'tr'))
  }, [q.data, search, tag])

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.background }]} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={q.isRefetching} tintColor={c.primary} onRefresh={() => void q.refetch()} />}
      >
        <Text variant="heading" accessibilityRole="header">
          Öğrenciler
        </Text>
        <Button label="Öğrenci ekle" variant="secondary" onPress={() => router.push('/ogrenci-duzenle')} />
        <TextField label="Ara" value={search} onChangeText={setSearch} placeholder="Öğrenci adı" autoCorrect={false} />
        {q.data?.tags.length ? (
          <Chips label="Etiket" options={q.data.tags.map(t => ({ value: t.id, label: t.name }))} value={tag} allowClear onChange={setTag} />
        ) : null}

        {q.isError ? (
          <View style={styles.block}>
            <EmptyState icon={{ ios: 'wifi.exclamationmark', android: 'wifi_off' }} title="Öğrenciler yüklenemedi" description="İnternet bağlantınızı kontrol edip tekrar deneyin." />
            <Button label="Tekrar dene" onPress={() => void q.refetch()} />
          </View>
        ) : q.isPending ? (
          <Text tone="muted">Yükleniyor…</Text>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={{ ios: 'person.2', android: 'group' }}
            title={search || tag ? 'Eşleşen öğrenci yok' : 'Henüz öğrenciniz yok'}
            description={search || tag ? 'Aramayı ya da etiketi değiştirin.' : 'İlk öğrencinizi "Öğrenci ekle" ile ekleyin.'}
          />
        ) : (
          rows.map(r => (
            <Pressable
              key={r.student_id}
              accessibilityRole="link"
              accessibilityLabel={`${r.student_full_name}, ${STATUS_LABEL[r.status]}`}
              onPress={() => router.push({ pathname: '/ogrenci', params: { id: r.student_id } })}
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
