import { useState } from 'react'
import { useLocalSearchParams } from 'expo-router'

import { BookLine } from '@/teacher/book-list'
import { useAssignBook, useWorkspaceBooks } from '@/teacher/plan-queries'
import { BackLink } from '@/ui/back-link'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// KİTAP ATA — web öğrenci sayfasındaki "Kitap ata" ile aynı servis: kitap
// aktif döneme Aktif olarak atanır; tarihler Kaynak Planı'nda (web).
export default function AssignBook() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [search, setSearch] = useState('')
  const books = useWorkspaceBooks(search)
  const assign = useAssignBook()
  const [done, setDone] = useState<Set<string>>(new Set())

  return (
    <Screen>
      <BackLink label="Öğrenci" />
      <Text variant="heading" accessibilityRole="header">
        Kitap ata
      </Text>
      <TextField label="Kitap ya da yayın ara" value={search} onChangeText={setSearch} autoCorrect={false} />
      {queryFallback(books, { what: 'Kitaplar' })}
      {books.data?.length === 0 ? <Text tone="muted">Kitap bulunamadı. Yeni kitabı web&apos;deki Kitaplar ekranından ekleyin.</Text> : null}
      {(books.data ?? []).map(b => (
        <BookLine
          key={b.id}
          b={b}
          right={
            done.has(b.id) ? (
              <Text variant="caption" tone="success">
                Atandı
              </Text>
            ) : (
              <Button
                label="Ata"
                variant="secondary"
                disabled={assign.isPending}
                onPress={() => assign.mutate({ studentId: id!, bookId: b.id }, { onSuccess: () => setDone(s => new Set(s).add(b.id)) })}
              />
            )
          }
        />
      ))}
    </Screen>
  )
}
