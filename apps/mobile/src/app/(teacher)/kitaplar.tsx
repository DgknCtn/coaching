import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { FlashList } from '@shopify/flash-list'

import { BookLine } from '@/teacher/book-list'
import { useExportBooks, useWorkspaceBooks } from '@/teacher/plan-queries'
import { space } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { ScreenRoot } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// KİTAPLIK — çalışma alanının kitapları. Atama öğrenci sayfasından; kitap
// ekleme, yapı (bölüm/test) ve konu eşleme web'deki Kitaplar ekranında.
// FlashList (P10c): kütüphane yüzlerce kitap olabilir; satırlar durumsuz
// (BookLine), geri dönüşüm güvenli. Başlık ELEMAN olarak: arama odağı kalır.
export default function Books() {
  const [search, setSearch] = useState('')
  const q = useWorkspaceBooks(search)
  const exp = useExportBooks()
  const fb = queryFallback(q, { what: 'Kitaplar' })
  const header = (
    <View style={styles.header}>
      <TextField label="Kitap ya da yayın ara" value={search} onChangeText={setSearch} autoCorrect={false} />
      <Text variant="caption" tone="muted">
        {"Kitap ekleme ve bölüm/test yapısını düzenleme web'deki Kitaplar ekranında. Öğrenciye kitap atamak için öğrencinin sayfasını açın."}
      </Text>
      <Button label="Yedeği dışa aktar (CSV)" variant="secondary" loading={exp.isPending} onPress={() => exp.mutate()} />
    </View>
  )
  return (
    <ScreenRoot>
      <FlashList
        contentInsetAdjustmentBehavior="automatic"
        data={fb ? [] : (q.data ?? [])}
        keyExtractor={b => b.id}
        ListHeaderComponent={header}
        ListEmptyComponent={<View>{fb ?? <Text tone="muted">Kitap bulunamadı.</Text>}</View>}
        ItemSeparatorComponent={Gap}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => <BookLine b={item} />}
      />
    </ScreenRoot>
  )
}

const Gap = () => <View style={{ height: space[3] }} />

const styles = StyleSheet.create({
  content: { padding: space[5] },
  header: { gap: space[4], paddingBottom: space[4] },
})
