import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'

import { possessive } from '@iz/shared/format'
import { EXAM_TYPE_OPTIONS } from '@iz/shared/validation'
import { BookCover } from '@/teacher/book-cover'
import { useFirstWeek, usePickFirstBook, useSuggestedBooks } from '@/teacher/setup-queries'
import { useCreateStudent } from '@/teacher/student-queries'
import { space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Chips } from '@/ui/chips'
import { ListGroup } from '@/ui/list-group'
import { ListRow } from '@/ui/list-row'
import { Mascot } from '@/ui/mascot'
import { queryFallback } from '@/ui/query-fallback'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'

const open = (pathname: '/odev-ver' | '/ogrenci-erisim' | '/kitap-ata', id: string) => router.push({ pathname, params: pathname === '/odev-ver' ? { id, ilk: '1' } : { id } })

// İLK HAFTA (docs/mobil-ux-plan.md §5.3): öğrenci → kitap → ödev → hazır.
// Adım kayıtlı değildir, veriden bulunur: yarıda bırakan kaldığı yerden sürer.
export default function Setup() {
  const { c } = useTheme()
  const q = useFirstWeek()
  const fb = queryFallback(q, { what: 'Kurulum' })
  if (fb) return <Screen>{fb}</Screen>
  if (!q.data) return null
  const { student, books, homework } = q.data
  const step = !student ? 0 : homework > 0 ? 3 : books > 0 ? 2 : 1
  return (
    <Screen>
      <View style={styles.bars} accessible accessibilityRole="progressbar" accessibilityLabel={step === 3 ? 'Üç adım da tamam' : `${step + 1}. adım, toplam 3`}>
        {[0, 1, 2].map(n => (
          <View key={n} style={[styles.bar, { backgroundColor: c.primary, opacity: n < step || n === step ? 1 : 0.22 }]} />
        ))}
      </View>
      {!student ? <FirstStudent /> : step === 1 ? <FirstBook student={student} /> : step === 2 ? <FirstHomework student={student} /> : <Ready student={student} />}
    </Screen>
  )
}

type Student = NonNullable<NonNullable<ReturnType<typeof useFirstWeek>['data']>['student']>
const firstName = (s: Student) => s.full_name.trim().split(/\s+/)[0]

const Title = ({ children }: { children: string }) => (
  <Text variant="heading" accessibilityRole="header">
    {children}
  </Text>
)

function FirstStudent() {
  const create = useCreateStudent()
  const [name, setName] = useState('')
  const [exam, setExam] = useState<string | null>(null)
  return (
    <>
      <Title>İlk öğrenciniz kim?</Title>
      <TextField label="Öğrencinin adı" value={name} onChangeText={setName} autoCapitalize="words" autoCorrect={false} maxLength={120} placeholder="ör. Elif Kaplan" />
      <Chips label="Hangi sınava hazırlanıyor?" options={EXAM_TYPE_OPTIONS} value={exam} allowClear onChange={setExam} />
      <Button label="Devam" disabled={name.trim().length < 2} loading={create.isPending} onPress={() => create.mutate({ input: { fullName: name.trim(), examType: exam ?? '' }, services: [] })} />
    </>
  )
}

function FirstBook({ student }: { student: Student }) {
  const books = useSuggestedBooks(student.exam_type, true)
  const pick = usePickFirstBook()
  return (
    <>
      <Title>{`${firstName(student)} hangi kitaptan çalışıyor?`}</Title>
      {queryFallback(books, { what: 'Kitaplar' })}
      {books.data?.length ? (
        <ListGroup>
          {books.data.map(b => (
            <ListRow
              key={b.id}
              title={b.title}
              subtitle={[b.subject, b.publisher].filter(Boolean).join(' · ')}
              leading={<BookCover subject={b.subject} />}
              onPress={() => {
                if (!pick.isPending) pick.mutate({ studentId: student.id, book: b }, { onSuccess: () => open('/odev-ver', student.id) })
              }}
            />
          ))}
        </ListGroup>
      ) : null}
      {books.data ? (
        books.data.length ? (
          <Button label="Başka kitap ara" variant="ghost" onPress={() => open('/kitap-ata', student.id)} />
        ) : (
          <Text tone="muted">Henüz kitap yok. İlk kitabı web’deki Kitaplar ekranından ekleyin; buraya döndüğünüzde kaldığınız yerden sürer.</Text>
        )
      ) : null}
    </>
  )
}

const FirstHomework = ({ student }: { student: Student }) => (
  <>
    <Title>{`${possessive(firstName(student))} ilk ödevi`}</Title>
    <Text tone="muted">Kitap hazır. Sayfaları ya da testleri seçin; teslim günü önerilir.</Text>
    <Button label="İlk ödevi ver" onPress={() => open('/odev-ver', student.id)} />
  </>
)

const Ready = ({ student }: { student: Student }) => (
  <>
    <View style={styles.party}>
      <Mascot pose="cheer" height={180} />
    </View>
    <Title>{`${possessive(firstName(student))} ilk haftası hazır`}</Title>
    <Text tone="muted">Kullanıcı adını ve PIN’ini gönderin; ödevini telefonunda görsün.</Text>
    <Button label="Giriş bilgilerini gönder" onPress={() => open('/ogrenci-erisim', student.id)} />
    <Button label="Bugün’e dön" variant="ghost" onPress={() => router.replace('/bugun')} />
  </>
)

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', gap: space[1] },
  bar: { flex: 1, height: 4, borderRadius: 2 },
  party: { alignItems: 'center' },
})
