import { Pressable, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'

import { parentTempoSentence } from '@iz/shared/plan-pace'
import { ParentScreen } from '@/parent/parent-screen'
import { ParentSection } from '@/parent/section'
import { useParentStudent } from '@/parent/queries'
import { space, useTheme } from '@/theme/tokens'
import { Arrow } from '@/ui/icon'
import { ListGroup } from '@/ui/list-group'
import { Metrics } from '@/ui/metrics'
import { Text } from '@/ui/text'
import { queryFallback } from '@/ui/query-fallback'

// VELİ · KİTAPLAR — web /parent "Dönem geneli", "Plan ve tempo" ve "Kitap
// ilerlemesi" bölümleri; tempo cümlesi ortak (@iz/shared/plan-pace).
type Progress = {
  student_book_assignment_id: string
  book_id: string
  book_title: string
  subject: string | null
  completion_percentage: number | null
  total_tests: number | null
  completed_tests: number | null
  /** 205 öncesi görünümde yok. */
  previous_tests?: number | null
  start_date: string | null
  target_end_date: string | null
  tracking_mode: string | null
}

function Books({ studentId }: { studentId: string }) {
  const { c } = useTheme()
  const q = useParentStudent(studentId)
  const fb = queryFallback(q, { what: 'Kitap ilerlemesi' })
  if (fb) return fb
  const r = q.data?.bookProgress
  if (!r || !r.ok) return <ParentSection title="Kitap ilerlemesi" unavailable />
  const books = r.data as unknown as Progress[]
  if (books.length === 0) return <ParentSection title="Kitap ilerlemesi" description="Henüz atanmış kitap yok." />
  const total = books.reduce((s, p) => s + Number(p.total_tests ?? 0), 0)
  const done = books.reduce((s, p) => s + Number(p.completed_tests ?? 0), 0)
  return (
    <View style={{ gap: space[3] }}>
      <ParentSection title="Dönem geneli">
        <Metrics
          items={[
            { label: 'Genel ilerleme', value: `%${total > 0 ? Math.round((done / total) * 100) : 0}` },
            { label: 'Tamamlanan çalışma', value: `${done}/${total}` },
            { label: 'Aktif kitap', value: books.length },
          ]}
        />
      </ParentSection>
      <ListGroup title="Plan ve tempo">
        {books.map(p => {
          const t = parentTempoSentence({
            startDate: p.start_date,
            targetEndDate: p.target_end_date,
            totalUnits: Number(p.total_tests ?? 0),
            completedUnits: Number(p.completed_tests ?? 0),
            previouslyCompleted: Number(p.previous_tests ?? 0),
            trackingMode: (p.tracking_mode ?? undefined) as never,
          })
          return (
            <Pressable
              key={p.student_book_assignment_id}
              accessibilityRole="link"
              onPress={() => router.push({ pathname: '/veli-kitap', params: { student: studentId, id: p.book_id } })}
              style={({ pressed }) => [styles.book, pressed && { backgroundColor: c.muted }]}
            >
              <View style={styles.bookText}>
                <Text style={{ fontWeight: '600' }}>{p.book_title}</Text>
                <Text variant="small" tone={t.tone === 'warn' ? 'destructive' : t.tone === 'done' ? 'success' : 'muted'}>
                  {t.sentence}
                </Text>
                <Text variant="caption" tone="muted">
                  {Number(p.completed_tests ?? 0)}/{Number(p.total_tests ?? 0)} · %{Number(p.completion_percentage ?? 0)}
                </Text>
              </View>
              <Arrow to="right" />
            </Pressable>
          )
        })}
      </ListGroup>
    </View>
  )
}

export default function ParentBooks() {
  return <ParentScreen title="Kitaplar">{child => <Books studentId={child.id} />}</ParentScreen>
}

const styles = StyleSheet.create({
  book: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3], paddingHorizontal: space[4] },
  bookText: { flex: 1, gap: space[1] },
})
