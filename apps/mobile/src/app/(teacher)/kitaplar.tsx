import { useState } from 'react'

import { BookLine } from '@/teacher/book-list'
import { useExportBooks, useWorkspaceBooks } from '@/teacher/plan-queries'
import { Button } from '@/ui/button'
import { BackLink } from '@/ui/back-link'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// KİTAPLIK — çalışma alanının kitapları. Atama öğrenci sayfasından; kitap
// ekleme, yapı (bölüm/test) ve konu eşleme web'deki Kitaplar ekranında.
export default function Books() {
  const [search, setSearch] = useState('')
  const q = useWorkspaceBooks(search)
  const exp = useExportBooks()
  return (
    <Screen>
      <BackLink label="Daha" />
      <Text variant="heading" accessibilityRole="header">
        Kitaplar
      </Text>
      <TextField label="Kitap ya da yayın ara" value={search} onChangeText={setSearch} autoCorrect={false} />
      <Text variant="caption" tone="muted">
        Kitap ekleme ve bölüm/test yapısını düzenleme web'deki Kitaplar ekranında. Öğrenciye kitap atamak için öğrencinin sayfasını açın.
      </Text>
      <Button label="Yedeği dışa aktar (CSV)" variant="secondary" loading={exp.isPending} onPress={() => exp.mutate()} />
      {queryFallback(q, { what: 'Kitaplar' })}
      {q.data?.length === 0 ? <Text tone="muted">Kitap bulunamadı.</Text> : null}
      {(q.data ?? []).map(b => (
        <BookLine key={b.id} b={b} />
      ))}
    </Screen>
  )
}
