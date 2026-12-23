import { useState } from 'react'
import { Linking, View } from 'react-native'

import { formatDateTr } from '@iz/shared/format'
import { parentNotebookLines } from '@iz/shared/parent-notebook'
import { parentStatusBanner } from '@iz/shared/parent-status'
import { parentWeekLines } from '@iz/shared/parent-week'
import { usePref, WelcomeCard } from '@/features/first-run'
import { NotificationPrompt } from '@/features/notification-prompt'
import { prefs } from '@/lib/prefs'
import { ParentScreen } from '@/parent/parent-screen'
import { useParentNotes, useParentStudent, useParentWeek, useTeacherContact, type LinkedStudent } from '@/parent/queries'
import { ParentSection } from '@/parent/section'
import { WeekCardSheet } from '@/parent/week-card'
import { space, useTheme } from '@/theme/tokens'
import { BatchRow } from '@/ui/batch-row'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { ListGroup } from '@/ui/list-group'
import { ListRow } from '@/ui/list-row'
import { queryFallback } from '@/ui/query-fallback'
import { SkeletonList } from '@/ui/skeleton'
import { Text } from '@/ui/text'
import { toast } from '@/ui/toast'
import { WeekTrail } from '@/ui/week-trail'
import { WeeksChart } from '@/ui/weeks-chart'

// VELİ ÖZETİ (docs/mobil-ux-plan.md §6.3): tek cümle, haftanın izi, 6 hafta.
// Web /parent ile aynı veri ve aynı ilke: panel yalnız görüntülemedir;
// sorgusu düşen bölüm "alınamadı" der, boş görünmez.
const lessonAt = (iso: string) => new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

function Week({ child }: { child: LinkedStudent }) {
  const q = useParentWeek(child.id)
  const [sharing, setSharing] = useState(false)
  if (!q.data) return q.isError ? <ParentSection title="Bu hafta" unavailable /> : <SkeletonList rows={2} />
  const w = q.data
  const { line, compare } = parentWeekLines(child.full_name, w)
  return (
    <>
      <Card style={{ gap: space[3] }}>
        <Text variant="title">{line}</Text>
        {w.trail ? <WeekTrail days={w.trail} today={w.today} /> : null}
        {compare ? <Text tone="muted">{compare}</Text> : null}
        <Button label="Haftalık kartı paylaş" variant="secondary" onPress={() => setSharing(true)} />
      </Card>
      {w.nextSessionAt ? (
        <ListGroup>
          <ListRow title="Sıradaki ders" subtitle={lessonAt(w.nextSessionAt)} />
        </ListGroup>
      ) : null}
      <Card>
        <WeeksChart counts={w.weeks.map(x => x.delivered)} />
      </Card>
      <WeekCardSheet visible={sharing} onClose={() => setSharing(false)} line={line} week={w} />
    </>
  )
}

function TeacherNotes({ studentId }: { studentId: string }) {
  const notes = useParentNotes(studentId).data
  if (!notes?.length) return null
  return (
    <ParentSection title="Öğretmeninden">
      {notes.map(n => (
        <View key={n.id}>
          <Text>{n.note_text}</Text>
          <Text variant="small" tone="muted">
            {formatDateTr(n.created_at)}
          </Text>
        </View>
      ))}
    </ParentSection>
  )
}

function Overview({ child }: { child: LinkedStudent }) {
  const { c } = useTheme()
  const studentId = child.id
  const q = useParentStudent(studentId)
  // Karşılama kartı görünen oturumda bildirim kartı beklemez (§5.4: en çok biri).
  const [welcomed] = usePref(prefs.welcomeSeen)
  const d = q.data
  const fb = queryFallback(q, { what: 'Özet' })
  if (fb) return fb
  if (!d) return <Text tone="muted">Bilgiler alınamadı. Aşağı çekerek yenileyin.</Text>

  const banner = parentStatusBanner(d.batchSummary, d.bookProgress.ok ? d.bookProgress.data.length : null)
  return (
    <View style={{ gap: space[4] }}>
      <WelcomeCard name={null} body="Çocuğunuzun haftalık ödevleri, kitap ilerlemesi ve ders ödemeleri burada. Burada yalnız izlersiniz; değişiklik yapılmaz." />
      <Week child={child} />
      {banner.kind === 'unknown' ? (
        <ParentSection title="Ödev durumu şu an alınamadı" description="Gecikmiş çalışma olup olmadığı şu an gösterilemiyor. Bu, gecikme olmadığı anlamına gelmez." />
      ) : banner.kind === 'overdue' ? (
        <View style={{ borderLeftWidth: 4, borderLeftColor: c.warning, paddingLeft: space[3], gap: 2 }}>
          <Text style={{ fontWeight: '600' }}>{banner.title}</Text>
          {banner.more.map(line => (
            <Text key={line} variant="small" tone="muted">
              {line}
            </Text>
          ))}
        </View>
      ) : null}
      <TeacherNotes studentId={studentId} />

      <ParentSection title="Son ödevler" unavailable={!d.batches.ok}>
        {d.batches.ok && d.batches.data.length === 0 ? <Text variant="small" tone="muted">Henüz ödev yok.</Text> : null}
        {d.batches.ok
          ? d.batches.data.map(b => (
              <View key={b.id as string} style={{ paddingVertical: space[2] }}>
                <BatchRow batch={b} />
              </View>
            ))
          : null}
      </ParentSection>

      {d.notebook ? (
        <ParentSection title="Soru çözümü">
          {parentNotebookLines(d.notebook).map(line => (
            <Text key={line} variant="small">
              {line}
            </Text>
          ))}
        </ParentSection>
      ) : null}
      <Teacher studentId={studentId} />
      {welcomed ? <NotificationPrompt message="Haftalık özet hazır olunca haber verelim mi?" /> : null}
    </View>
  )
}

/** Kime yazacağım? Numara yalnız öğretmen ayarlardan açtıysa görünür (201). */
function Teacher({ studentId }: { studentId: string }) {
  const teacher = useTeacherContact(studentId).data
  if (!teacher) return null
  const { name, whatsapp } = teacher
  return (
    <ParentSection title="Öğretmeni">
      <Text>{name}</Text>
      {whatsapp ? (
        <Button
          label="WhatsApp'tan yaz"
          variant="secondary"
          onPress={() => void Linking.openURL(whatsapp).catch(() => toast.error('WhatsApp açılamadı.'))}
        />
      ) : null}
    </ParentSection>
  )
}

export default function ParentOverview() {
  return <ParentScreen title="Özet">{child => <Overview key={child.id} child={child} />}</ParentScreen>
}
