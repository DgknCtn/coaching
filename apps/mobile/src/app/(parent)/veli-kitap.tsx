import { Pressable } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'

import { BookMapView } from '@/features/book-map-view'
import { useParentBookMap } from '@/parent/queries'
import { EmptyState } from '@/ui/empty-state'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'

// VELİ · KİTAP HARİTASI — salt okunur, veli dilinde (web /parent/students/[id]/books/[bookId]).
export default function ParentBookMap() {
  const { student, id } = useLocalSearchParams<{ student: string; id: string }>()
  const q = useParentBookMap(student, id)
  const back = (
    <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12}>
      <Text tone="primary">‹ Kitaplar</Text>
    </Pressable>
  )
  return (
    <Screen>
      {back}
      {q.isPending ? (
        <Text tone="muted">Yükleniyor…</Text>
      ) : !q.data ? (
        <EmptyState icon={{ ios: 'book.closed', android: 'menu_book' }} title="Kitap bulunamadı" description="Bu kitap öğrenciye atanmamış olabilir." />
      ) : (
        <BookMapView book={q.data.book} watchRows={q.data.watchRows} audience="parent" />
      )}
    </Screen>
  )
}
