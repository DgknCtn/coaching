import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { useQuery } from '@tanstack/react-query'

import { prefs } from '@/lib/prefs'
import { supabase } from '@/lib/supabase'
import { useCalendarStatus } from '@/teacher/calendar-queries'
import { useTeacher } from '@/teacher/use-teacher'
import { space } from '@/theme/tokens'
import { useTone } from '@/i18n/tone'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { Icon } from '@/ui/icon'
import { ListRow } from '@/ui/list-row'
import { ProgressBar } from '@/ui/progress'
import { Text } from '@/ui/text'

// İLK KULLANIM (mobile-app-plan §4.4). Hepsi bir kez; tercih cihazda.
//  - Hoş geldin kartı (üç rol, adıyla).
//  - Öğretmen kurulum listesi: veriden hesaplanır, kapatılabilir.
//  - Öğrenci ipuçları (Haftam'da 3 adım); profilde "İpuçlarını tekrar göster".

/** Açılıştaki değer: başka bileşenin yazdığı değişiklik bu oturuma yansımaz. */
export function usePref(read: () => Promise<boolean>) {
  const [v, setV] = useState<boolean | null>(null)
  useEffect(() => {
    void read().then(setV)
  }, [read])
  return [v, setV] as const
}

export function WelcomeCard({ name, body }: { name: string | null; body: string }) {
  const [seen, setSeen] = usePref(prefs.welcomeSeen)
  const greeting = useTone()('Hoş geldiniz', 'Hoş geldin')
  if (seen !== false) return null
  const close = () => {
    setSeen(true)
    void prefs.setWelcomeSeen(true)
  }
  return (
    <Card accessibilityLiveRegion="polite">
      <Text variant="title" accessibilityRole="header">
        {name ? `${greeting}, ${name}` : greeting}
      </Text>
      <Text tone="muted">{body}</Text>
      <Button label="Başlayalım" variant="secondary" onPress={close} />
    </Card>
  )
}

export type SetupStep = { key: string; label: string; done: boolean; href?: string; webOnly?: boolean }

/** Kurulum adımları — saf: sayılar ve takvim durumundan. */
export function setupSteps(counts: { students: number; books: number; homework: number; parents: number }, calendarConnected: boolean): SetupStep[] {
  return [
    { key: 'student', label: 'İlk öğrenciyi ekle', done: counts.students > 0, href: '/ogrenci-duzenle' },
    { key: 'book', label: 'İlk kitabı ekle', done: counts.books > 0, href: '/kitaplar' },
    { key: 'homework', label: 'İlk ödevi ver', done: counts.homework > 0, href: '/ogrenciler?hedef=odev' },
    { key: 'calendar', label: 'Takvimi bağla', done: calendarConnected, href: '/takvim' },
    { key: 'parent', label: 'Veli girişi oluştur', done: counts.parents > 0, href: '/ogrenciler' },
  ]
}

function useSetupCounts() {
  const t = useTeacher()
  return useQuery({
    queryKey: ['teacher', 'setup', t?.workspaceId],
    enabled: !!t,
    queryFn: async () => {
      const ws = t!.workspaceId
      const head = { count: 'exact' as const, head: true }
      const [students, books, homework, parents] = await Promise.all([
        supabase.from('students').select('*', head).eq('workspace_id', ws),
        supabase.from('books').select('*', head).eq('workspace_id', ws),
        supabase.from('homework_batches').select('*', head).eq('workspace_id', ws),
        supabase.from('workspace_members').select('*', head).eq('workspace_id', ws).eq('role', 'parent'),
      ])
      const err = students.error ?? books.error ?? homework.error ?? parents.error
      if (err) throw err
      return { students: students.count ?? 0, books: books.count ?? 0, homework: homework.count ?? 0, parents: parents.count ?? 0 }
    },
  })
}

export function SetupChecklist() {
  const [hidden, setHidden] = usePref(prefs.setupHidden)
  const counts = useSetupCounts()
  const calendar = useCalendarStatus()
  if (hidden !== false || !counts.data) return null
  const steps = setupSteps(counts.data, calendar.data?.connection?.status === 'active')
  const done = steps.filter(s => s.done).length
  if (done === steps.length) return null
  const hide = () => {
    setHidden(true)
    void prefs.setSetupHidden(true)
  }
  return (
    <Card padded={false}>
      <View style={styles.setup}>
        <View style={styles.head}>
          <Text variant="title" style={styles.flex} accessibilityRole="header">
            Kurulum {done}/{steps.length}
          </Text>
          <Button label="Gizle" variant="ghost" onPress={hide} />
        </View>
        <ProgressBar value={done / steps.length} label="Kurulum ilerlemesi" />
      </View>
      {steps.map(s => (
        <ListRow
          key={s.key}
          title={s.label}
          leading={
            <Icon
              name={s.done ? { ios: 'checkmark.circle.fill', android: 'check_circle' } : { ios: 'circle', android: 'radio_button_unchecked' }}
              color={s.done ? 'success' : 'mutedForeground'}
              label={s.done ? 'Tamam' : 'Yapılacak'}
            />
          }
          onPress={s.done || !s.href ? undefined : () => router.push(s.href as never)}
        />
      ))}
    </Card>
  )
}

export const STUDENT_TIPS = [
  { title: 'Bitirince işaretle', body: 'Çalışman bitince yanındaki daireye dokun; öğretmenin görür ve onaylar.' },
  { title: 'Soru sayını gir', body: 'Test çözdüysen doğru, yanlış ve boş sayını gir; ilerlemen buna göre hesaplanır.' },
  { title: 'Hatanı fotoğrafla', body: 'Yanlış yaptığın soruyu Hata Defteri\'ne fotoğrafla ekle; tekrar günü gelince hatırlatırız.' },
] as const

/** Öğrenci ipuçları: üç adım, bir kez. */
export function StudentTips() {
  const [seen, setSeen] = usePref(prefs.tipsSeen)
  const [i, setI] = useState(0)
  if (seen !== false) return null
  const tip = STUDENT_TIPS[i]
  const last = i === STUDENT_TIPS.length - 1
  const finish = () => {
    setSeen(true)
    void prefs.setTipsSeen(true)
  }
  return (
    <Card accessibilityLiveRegion="polite">
      <Text variant="caption" tone="muted">
        İpucu {i + 1} / {STUDENT_TIPS.length}
      </Text>
      <Text style={{ fontWeight: '700' }} accessibilityRole="header">
        {tip.title}
      </Text>
      <Text tone="muted">{tip.body}</Text>
      <View style={styles.head}>
        <Button label="Atla" variant="ghost" onPress={finish} />
        <View style={styles.flex} />
        <Button label={last ? 'Anladım' : 'Sonraki'} onPress={() => (last ? finish() : setI(i + 1))} />
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  setup: { paddingTop: space[2], paddingHorizontal: space[4], paddingBottom: space[2], gap: space[2] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  flex: { flex: 1 },
})
