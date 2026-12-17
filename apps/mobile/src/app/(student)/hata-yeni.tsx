import { useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { Image } from 'expo-image'

import { ANSWERS, MISTAKE_REASONS, REASON_LABEL, type MistakeReason } from '@iz/shared/mistakes/reasons'
import { examTagsFor, type ExamTag } from '@iz/shared/mistakes/net'
import { useCreateMistake, useMistakeFormOptions } from '@/student/mistake-queries'
import { discardLocal, pickAndPrepare, PhotoError, type Uploaded } from '@/student/photo'
import { useStudent } from '@/student/use-student'
import { radius, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Chips } from '@/ui/chips'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { toast } from '@/ui/toast'

// HATA EKLE — web formuyla (components/mistakes/mistake-form.tsx) aynı
// alanlar ve aynı doğrulama (@iz/shared/mistakes/schema, servis).
/** Kitabın testleri bundan fazlaysa düğme listesi yerine "Sayfa / soru" alanı kullanılır. */
const MAX_TEST_CHIPS = 30

export default function NewMistake() {
  const { c } = useTheme()
  const student = useStudent().data
  const options = useMistakeFormOptions().data
  const create = useCreateMistake()
  const tags = useMemo(() => examTagsFor(student?.examType), [student?.examType])

  const [examTag, setExamTag] = useState<ExamTag | null>(null)
  const [scopeId, setScopeId] = useState<string | null>(null)
  const [subjectText, setSubjectText] = useState('')
  const [subjectError, setSubjectError] = useState<string | null>(null)
  const [topicId, setTopicId] = useState<string | null>(null)
  const [topicText, setTopicText] = useState('')
  const [bookId, setBookId] = useState<string | null>(null)
  const [bookTestId, setBookTestId] = useState<string | null>(null)
  const [sourceText, setSourceText] = useState('')
  const [pageRef, setPageRef] = useState('')
  const [reason, setReason] = useState<MistakeReason | null>(null)
  const [studentAnswer, setStudentAnswer] = useState<string | null>(null)
  const [correctAnswer, setCorrectAnswer] = useState<string | null>(null)
  const [solutionNote, setSolutionNote] = useState('')
  const [photos, setPhotos] = useState<{ question?: Uploaded; solution?: Uploaded }>({})
  const [uploading, setUploading] = useState<'question' | 'solution' | null>(null)
  // Kaydedilmeden çıkılırsa cihazdaki hazırlanmış fotoğraflar silinir;
  // kaydedilenler giden kutusuna devredilir (gönderilince o siler).
  const photosRef = useRef(photos)
  const handedOff = useRef(false)
  useEffect(() => {
    photosRef.current = photos
  }, [photos])
  useEffect(
    () => () => {
      if (handedOff.current) return
      const p = photosRef.current
      for (const x of [p.question, p.solution]) if (x) discardLocal(x.localUri)
    },
    []
  )

  const tag = examTag ?? tags[0] ?? 'GENEL'
  const subject = options?.subjects.find(s => s.id === scopeId)
  const book = options?.books.find(b => b.id === bookId)

  async function addPhoto(slot: 'question' | 'solution', source: 'camera' | 'library') {
    if (!student) return
    setUploading(slot)
    try {
      const up = await pickAndPrepare(source, student)
      if (up) {
        if (photos[slot]) discardLocal(photos[slot]!.localUri)
        setPhotos(p => ({ ...p, [slot]: up }))
      }
    } catch (e) {
      toast.error(e instanceof PhotoError ? e.message : 'Fotoğraf eklenemedi.')
    } finally {
      setUploading(null)
    }
  }

  function removePhoto(slot: 'question' | 'solution') {
    const p = photos[slot]
    if (p) discardLocal(p.localUri)
    setPhotos(prev => ({ ...prev, [slot]: undefined }))
  }

  function save() {
    // Alanın yanında söylenir (yalnız kısa bir balon kaybolup gidiyordu ve
    // ortak doğrulamanın "Ders seçin." metni öğrenciye "siz" diyordu).
    if (!scopeId && !subjectText.trim()) {
      setSubjectError('Dersi seç ya da adını yaz.')
      toast.error('Dersi seç ya da adını yaz.')
      return
    }
    if (!reason) {
      toast.error('Hatanın nedenini seç.')
      return
    }
    const attached = [photos.question, photos.solution].filter((x): x is Uploaded => !!x)
    create.mutate(
      {
        photos: attached,
        input: {
          examTag: tag,
          scopeId,
          subjectText: scopeId ? null : subjectText,
          topicId,
          topicText: topicId ? null : topicText,
          bookId,
          bookTestId,
          sourceText: bookId ? null : sourceText,
          pageRef,
          reason,
          studentAnswer: studentAnswer as never,
          correctAnswer: correctAnswer as never,
          solutionNote,
          questionPhotoPath: photos.question?.path ?? null,
          solutionPhotoPath: photos.solution?.path ?? null,
        },
      },
      {
        onSuccess: () => {
          handedOff.current = true
          router.back()
        },
      }
    )
  }

  // Çizim fonksiyonu (bileşen DEĞİL): her çizimde yeni bileşen türü yaratılsaydı
  // alan baştan kurulur, fotoğraf titrerdi.
  const photoSlot = (slot: 'question' | 'solution', label: string) => (
    <View style={styles.block}>
      <Text variant="small" style={{ fontWeight: '600' }}>
        {label}
      </Text>
      {photos[slot] ? (
        <View style={styles.block}>
          <Image source={{ uri: photos[slot]!.localUri }} style={styles.photo} contentFit="cover" accessibilityLabel={label} />
          <Button label="Fotoğrafı kaldır" variant="ghost" onPress={() => removePhoto(slot)} />
        </View>
      ) : uploading === slot ? (
        <ActivityIndicator color={c.primary} accessibilityLabel="Fotoğraf yükleniyor" />
      ) : (
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button label="Fotoğraf çek" variant="secondary" onPress={() => void addPhoto(slot, 'camera')} />
          </View>
          <View style={styles.flex}>
            <Button label="Galeriden seç" variant="secondary" onPress={() => void addPhoto(slot, 'library')} />
          </View>
        </View>
      )}
    </View>
  )

  return (
    <Screen>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12}>
          <Text tone="primary">‹ Geri</Text>
        </Pressable>
        <Text variant="heading" accessibilityRole="header">
          Hata ekle
        </Text>
      </View>

      {photoSlot('question', 'Soru fotoğrafı')}
      <Text variant="caption" tone="muted">
        Fotoğrafta yalnız soru olsun; yüz, isim ya da başka kişisel bilgi çekme.
      </Text>

      {tags.length > 1 ? (
        <Chips label="Sınav" options={tags.map(t => ({ value: t, label: t }))} value={tag} onChange={v => setExamTag(v ?? tags[0])} />
      ) : null}

      {options?.subjects.length ? (
        <Chips
          label="Ders"
          options={options.subjects.map(s => ({ value: s.id, label: s.name }))}
          value={scopeId}
          allowClear
          onChange={v => {
            setScopeId(v)
            setTopicId(null)
          }}
        />
      ) : null}
      {!scopeId ? <TextField
          label={options?.subjects.length ? 'Ya da ders adı' : 'Ders'}
          value={subjectText}
          onChangeText={t => {
            setSubjectText(t)
            if (t.trim()) setSubjectError(null)
          }}
          maxLength={80}
          placeholder="Ders adı"
          error={subjectError}
        /> : null}

      {subject?.topics.length ? (
        <Chips label="Konu" options={subject.topics.map(t => ({ value: t.id, label: t.name }))} value={topicId} allowClear onChange={setTopicId} />
      ) : null}
      {!topicId ? <TextField label="Konu (isteğe bağlı)" value={topicText} onChangeText={setTopicText} maxLength={120} placeholder="ör. Türev" /> : null}

      {options?.books.length ? (
        <Chips
          label="Kaynak"
          options={options.books.map(b => ({ value: b.id, label: b.title }))}
          value={bookId}
          allowClear
          onChange={v => {
            setBookId(v)
            setBookTestId(null)
          }}
        />
      ) : null}
      {book?.tests.length ? (
        // Sayfa sayfa testi olan kitapta yüzlerce düğme diziliyor, "Deftere ekle"
        // çok aşağıda kalıyordu. Uzun listede seçim yerine "Sayfa / soru" alanı.
        book.tests.length <= MAX_TEST_CHIPS ? (
          <Chips label="Test" options={book.tests.map(t => ({ value: t.id, label: t.title }))} value={bookTestId} allowClear onChange={setBookTestId} />
        ) : null
      ) : null}
      {!bookId ? <TextField label="Kaynak adı (isteğe bağlı)" value={sourceText} onChangeText={setSourceText} maxLength={160} placeholder="ör. 3D TYT Deneme 4" /> : null}
      <TextField label="Sayfa / soru" value={pageRef} onChangeText={setPageRef} maxLength={40} placeholder="s.48 / 6" />

      <Chips label="Neden yanlış yaptın?" options={MISTAKE_REASONS.map(r => ({ value: r, label: REASON_LABEL[r] }))} value={reason} onChange={setReason} />
      <Chips
        label="Senin cevabın"
        options={ANSWERS.map(a => ({ value: a, label: a === 'bos' ? 'Boş' : a }))}
        value={studentAnswer}
        allowClear
        onChange={setStudentAnswer}
      />
      <Chips label="Doğru cevap" options={['A', 'B', 'C', 'D', 'E'].map(a => ({ value: a, label: a }))} value={correctAnswer} allowClear onChange={setCorrectAnswer} />
      <TextField
        label="Çözüm notu (isteğe bağlı)"
        value={solutionNote}
        onChangeText={setSolutionNote}
        maxLength={1000}
        multiline
        placeholder="Doğru yol neydi? Bir dahakine neye dikkat edeceksin?"
      />
      {photoSlot('solution', 'Çözüm fotoğrafı (isteğe bağlı)')}

      <Button label="Deftere ekle" loading={create.isPending} disabled={!!uploading} onPress={save} />
    </Screen>
  )
}

const styles = StyleSheet.create({
  header: { gap: space[2] },
  block: { gap: space[2] },
  row: { flexDirection: 'row', gap: space[3] },
  flex: { flex: 1 },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.lg },
})
