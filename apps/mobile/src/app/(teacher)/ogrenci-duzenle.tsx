import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Stack, router, useLocalSearchParams } from 'expo-router'

import { EXAM_TYPE_OPTIONS, LESSON_TYPE_OPTIONS, SERVICE_DRAFT_OPTIONS } from '@iz/shared/validation'
import { StudentLimitCard } from '@/features/purchase/moments'
import { useCreateStudent, useStudentForEdit, useUpdateStudent } from '@/teacher/student-queries'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Chips } from '@/ui/chips'
import { EmptyState } from '@/ui/empty-state'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// ÖĞRENCİ EKLE / DÜZENLE (mobile-app-plan §5.2) — `id` yoksa yeni öğrenci.
// Kural ve doğrulama web ile ortak (@iz/shared/services/teacher-students);
// hata mesajı servisten toast olarak gelir. Giriş bilgileri / PIN ayrı
// ekranda (ogrenci-erisim).
type Form = {
  fullName: string
  email: string
  phone: string
  guardianPhone: string
  gradeLevel: string
  examType: string
  lessonType: string
  notes: string
  // Revize 3.2 S4 — yalnız öğretmen görür (198); hiçbiri zorunlu değil.
  guardianName: string
  guardianRelation: '' | 'anne' | 'baba' | 'diger'
  guardian2Name: string
  guardian2Phone: string
  school: string
  schoolClass: string
  prepSchool: string
}
const EMPTY_PROFILE = { guardianName: '', guardianRelation: '' as const, guardian2Name: '', guardian2Phone: '', school: '', schoolClass: '', prepSchool: '' }
const EMPTY: Form = { fullName: '', email: '', phone: '', guardianPhone: '', gradeLevel: '', examType: '', lessonType: '', notes: '', ...EMPTY_PROFILE }

export default function StudentEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const existing = useStudentForEdit(id)
  const title = <Stack.Screen options={{ title: 'Öğrenciyi düzenle' }} />

  if (!id) return <StudentForm initial={EMPTY} />
  const fb = queryFallback(existing, { what: 'Öğrenci bilgileri' })
  if (fb) return <Screen>{title}{fb}</Screen>
  const s = existing.data
  if (!s) {
    return (
      <Screen>
        {title}
        <EmptyState icon={{ ios: 'person.crop.circle.badge.questionmark', android: 'person_off' }} title="Öğrenci bulunamadı" description="Öğrenci başka bir çalışma alanında olabilir." />
      </Screen>
    )
  }
  return (
    <StudentForm
      key={s.id}
      id={s.id}
      initial={{
        fullName: s.full_name,
        email: s.email ?? '',
        phone: s.phone ?? '',
        guardianPhone: s.guardian_phone ?? '',
        gradeLevel: s.grade_level ?? '',
        examType: s.exam_type ?? '',
        lessonType: s.lesson_type ?? '',
        notes: '',
        ...EMPTY_PROFILE,
        ...(s.profile ?? {}),
        guardianRelation: (s.profile?.guardianRelation ?? '') as Form['guardianRelation'],
      }}
    />
  )
}

function StudentForm({ id, initial }: { id?: string; initial: Form }) {
  const { c } = useTheme()
  const isEdit = !!id
  const create = useCreateStudent()
  const update = useUpdateStudent()
  const [f, setF] = useState<Form>(initial)
  const [services, setServices] = useState<string[]>([])

  const set = (k: keyof Form) => (v: string) => setF(p => ({ ...p, [k]: v }))
  const toggleService = (v: string) => setServices(p => (p.includes(v) ? p.filter(x => x !== v) : [...p, v]))

  const pending = create.isPending || update.isPending
  const dirty = services.length > 0 || (Object.keys(f) as (keyof Form)[]).some(k => f[k] !== initial[k])
  const submit = () => {
    if (isEdit) {
      // Not alanı düzenlemede gösterilmez → gönderilmez (eski not ezilmez).
      const { notes: _notes, ...input } = f
      update.mutate({ id: id!, input }, { onSuccess: () => router.back() })
    } else {
      create.mutate(
        { input: f, services },
        { onSuccess: r => r.success && router.replace({ pathname: '/ogrenci-erisim', params: { id: r.studentId } }) }
      )
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: isEdit ? 'Öğrenciyi düzenle' : 'Öğrenci ekle', gestureEnabled: !dirty }} />
      {isEdit ? null : <StudentLimitCard />}
      <TextField label="Ad Soyad" value={f.fullName} onChangeText={set('fullName')} maxLength={120} autoComplete="name" textContentType="name" />
      <TextField
        label="Veli telefonu (önerilir)"
        value={f.guardianPhone}
        onChangeText={set('guardianPhone')}
        keyboardType="phone-pad"
        maxLength={30}
      />
      <TextField label="Öğrenci telefonu" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" maxLength={30} />
      <TextField
        label="E-posta (isteğe bağlı)"
        value={f.email}
        onChangeText={set('email')}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <TextField label="Sınıf" value={f.gradeLevel} onChangeText={set('gradeLevel')} placeholder="Örn. 12. Sınıf, Mezun" maxLength={30} />
      <Chips label="Hazırlık programı" options={EXAM_TYPE_OPTIONS} value={f.examType || null} allowClear onChange={v => set('examType')(v ?? '')} />
      <Chips label="Çalışma modeli" options={LESSON_TYPE_OPTIONS} value={f.lessonType || null} allowClear onChange={v => set('lessonType')(v ?? '')} />

      <Text variant="small" style={{ fontWeight: '600' }} accessibilityRole="header">
        Veli ve okul (isteğe bağlı · yalnız siz görürsünüz)
      </Text>
      <TextField label="Veli adı" value={f.guardianName} onChangeText={set('guardianName')} maxLength={120} />
      <Chips
        label="Yakınlığı"
        options={[
          { value: 'anne', label: 'Anne' },
          { value: 'baba', label: 'Baba' },
          { value: 'diger', label: 'Diğer' },
        ]}
        value={f.guardianRelation || null}
        allowClear
        onChange={v => setF(p => ({ ...p, guardianRelation: (v ?? '') as Form['guardianRelation'] }))}
      />
      <TextField label="İkinci veli adı" value={f.guardian2Name} onChangeText={set('guardian2Name')} maxLength={120} />
      <TextField label="İkinci veli telefonu" value={f.guardian2Phone} onChangeText={set('guardian2Phone')} keyboardType="phone-pad" maxLength={30} />
      <TextField label="Okul" value={f.school} onChangeText={set('school')} maxLength={160} />
      <TextField label="Şube" value={f.schoolClass} onChangeText={set('schoolClass')} placeholder="12-B" maxLength={40} />
      <TextField label="Dershane ya da kurs" value={f.prepSchool} onChangeText={set('prepSchool')} maxLength={160} />

      {!isEdit ? (
        <>
          <View style={styles.block} accessibilityRole="list" accessibilityLabel="Hizmetler">
            <Text variant="small" style={{ fontWeight: '600' }}>
              Hizmetler (pasif taslak açılır, sonra web panelinden etkinleştirilir)
            </Text>
            {SERVICE_DRAFT_OPTIONS.map(o => {
              const on = services.includes(o.value)
              return (
                <Pressable
                  key={o.value}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  onPress={() => toggleService(o.value)}
                  style={[styles.toggle, { borderColor: on ? c.primary : c.border, backgroundColor: on ? c.muted : c.card }]}
                >
                  <Text>{on ? '☑' : '☐'}  {o.label}</Text>
                </Pressable>
              )
            })}
          </View>
          <TextField label="İlk görüşme notu (isteğe bağlı)" value={f.notes} onChangeText={set('notes')} maxLength={2000} multiline />
        </>
      ) : null}

      <Button label={isEdit ? 'Kaydet' : 'Öğrenciyi ekle'} disabled={f.fullName.trim().length < 2} loading={pending} onPress={submit} />
      {!isEdit ? (
        <Text variant="caption" tone="muted">
          Ekledikten sonra kullanıcı adı ve PIN ekranına geçersiniz.
        </Text>
      ) : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  block: { gap: space[2] },
  toggle: { minHeight: MIN_TOUCH, justifyContent: 'center', borderWidth: 1, borderRadius: radius.chip, paddingHorizontal: space[3] },
})
