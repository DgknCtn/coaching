import { useLocalSearchParams } from 'expo-router'

import { BookMapView } from '@/features/book-map-view'
import { useBookMap, useMarkVideo } from '@/student/books-queries'
import { Button } from '@/ui/button'
import { EmptyState } from '@/ui/empty-state'
import { Screen } from '@/ui/screen'
import { queryFallback } from '@/ui/query-fallback'

// KİTAP HARİTAM — salt okunur (web /student/books/[bookId]).
export default function BookMap() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const q = useBookMap(id)
  const mark = useMarkVideo()
  const fb = queryFallback(q, { what: 'Kitap haritası', sen: true })
  if (fb) return <Screen>{fb}</Screen>
  if (!q.data) {
    return (
      <Screen>
        <EmptyState icon={{ ios: 'book.closed', android: 'menu_book' }} title="Kitap bulunamadı" description="Bu kitap sana atanmamış olabilir." />
        <Button label="Tekrar dene" variant="secondary" onPress={() => void q.refetch()} />
      </Screen>
    )
  }
  const { book, watchRows } = q.data
  return (
    <Screen>
      <BookMapView
        book={book}
        watchRows={watchRows}
        audience="student"
        marking={mark.isPending}
        onMarkVideo={sectionId => mark.mutate({ assignmentId: book.assignmentId, sectionId })}
      />
    </Screen>
  )
}
