import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { mascotAsset, MASCOT_POSES } from '@iz/shared/mascot'
import { widgetDays } from '@iz/shared/student-widget'
import type { TrailDay } from '@iz/shared/week-trail'
import { IconPicker } from '@/features/icon-picker'
import { space, SurfaceTone } from '@/theme/tokens'
import { Avatar } from '@/ui/avatar'
import { Badge, CountBadge } from '@/ui/badge'
import { Banner } from '@/ui/banner'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { Celebration } from '@/ui/celebration'
import { BarChart, Sparkline } from '@/ui/chart'
import { Chips } from '@/ui/chips'
import { Dialog } from '@/ui/dialog'
import { EmptyState } from '@/ui/empty-state'
import { ErrorState } from '@/ui/error-state'
import { FocusCard } from '@/ui/focus-card'
import { ListRow } from '@/ui/list-row'
import { Mascot } from '@/ui/mascot'
import { PinInput } from '@/ui/pin-input'
import { ProgressBar, ProgressRing } from '@/ui/progress'
import { Screen } from '@/ui/screen'
import { SearchBar } from '@/ui/search-bar'
import { SegmentedControl } from '@/ui/segmented-control'
import { Select } from '@/ui/select'
import { Sheet } from '@/ui/sheet'
import { SkeletonList } from '@/ui/skeleton'
import { StatCard, StatRow } from '@/ui/stat-card'
import { Stepper } from '@/ui/stepper'
import { SwipeableRow } from '@/ui/swipeable-row'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { toast } from '@/ui/toast'
import { WeekTrail } from '@/ui/week-trail'
import { WorkCard } from '@/ui/work-card'
import { clearWidget, syncWidget } from '@/widgets/sync'

// BİLEŞEN GALERİSİ (mobile-app-plan §2.2, P1). Yalnız geliştirme
// derlemesinde: kök yerleşimde `__DEV__` korumalı. Aç: iz://dev-ui
// Açık/koyu tema ve büyük yazı simülatör ayarlarından denenir.
// Tek bölüm: iz://dev-ui?s=liste, nötr zemin: &zemin=notr (ekran görüntüsü için).

const TODAY = '2026-12-24'
const week = (done: number[], total: number[]): TrailDay[] => total.map((t, i) => ({ date: `2026-12-${21 + i}`, total: t, done: done[i] }))
const WEEKS = {
  'Gün ortası': week([3, 2, 1, 1, 0, 0, 0], [3, 2, 3, 3, 2, 0, 1]),
  'Bugün bitti': week([3, 2, 0, 3, 0, 0, 0], [3, 2, 2, 3, 2, 0, 1]),
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { s } = useLocalSearchParams<{ s?: string }>()
  if (s && !title.toLocaleLowerCase('tr').startsWith(s.toLocaleLowerCase('tr'))) return null
  return (
    <View style={styles.section}>
      <Text variant="small" tone="muted" accessibilityRole="header" style={styles.label}>
        {title.toLocaleUpperCase('tr')}
      </Text>
      {children}
    </View>
  )
}

export default function DevUi() {
  const { zemin } = useLocalSearchParams<{ zemin?: string }>()
  const [tone, setTone] = useState<'warm' | 'neutral'>(zemin === 'notr' ? 'neutral' : 'warm')
  return (
    <SurfaceTone value={tone}>
      <Gallery tone={tone} onTone={setTone} />
    </SurfaceTone>
  )
}

function Gallery({ tone, onTone }: { tone: 'warm' | 'neutral'; onTone: (tone: 'warm' | 'neutral') => void }) {
  const [day, setDay] = useState(TODAY)
  const [done, setDone] = useState(false)
  const [party, setParty] = useState(false)
  const [tab, setTab] = useState<'genel' | 'odev' | 'kitap'>('genel')
  const [q, setQ] = useState('')
  const [pin, setPin] = useState('')
  const [exam, setExam] = useState<string | null>(null)
  const [chip, setChip] = useState<string | null>('tyt')
  const [sheet, setSheet] = useState(false)
  const [dialog, setDialog] = useState(false)

  return (
    <Screen>
      <Button label="Kapat" variant="ghost" onPress={() => router.back()} />
      <Text variant="heading" accessibilityRole="header">
        Bileşen galerisi
      </Text>
      <SegmentedControl
        label="Zemin"
        value={tone}
        onChange={onTone}
        options={[
          { value: 'warm', label: 'Öğrenci' },
          { value: 'neutral', label: 'Öğretmen, veli' },
        ]}
      />

      <Section title="Tipografi">
        <Text variant="hero">Dev 40 · İıŞşĞğ</Text>
        <Text variant="heading">Başlık 28 · Çöğüş 1.250</Text>
        <Text variant="title">Ara başlık 18</Text>
        <Text>Gövde 16 · Çalışma alanının öğrencileri</Text>
        <Text style={{ fontWeight: '600' }}>Gövde 16, kalın · 0123456789</Text>
        <Text variant="small" tone="muted">
          Küçük 14 · ikincil
        </Text>
        <Text variant="caption">Alt yazı 13</Text>
      </Section>

      <Section title="Haftanın izi">
        {Object.entries(WEEKS).map(([name, days]) => (
          <Card key={name}>
            <Text variant="title">{name}</Text>
            <WeekTrail days={days} today={TODAY} selected={day} onSelect={setDay} />
          </Card>
        ))}
        <Card style={styles.row}>
          {Object.values(WEEKS).map((days, i) => (
            <WeekTrail key={i} days={days} today={TODAY} size="sm" />
          ))}
        </Card>
      </Section>

      <Section title="Maskot">
        <View style={styles.row}>
          {MASCOT_POSES.filter(p => mascotAsset(p) === p).map(p => (
            <Mascot key={p} pose={p} height={96} />
          ))}
        </View>
      </Section>

      <Section title="Odak kartı">
        <FocusCard value="5" title="çalışma onayını bekliyor" description="Ada, Kerem ve 2 öğrenci daha" action={{ label: 'Onayla', onPress: () => toast.success('Onayla') }} />
      </Section>

      <Section title="İş kartı">
        <WorkCard now subject="Matematik" title="Problemler Soru Bankası" detail="Sayfa 42–48" done={done} onToggle={setDone} onOpen={() => {}} />
        <WorkCard subject="Fizik" title="Basınç Testleri" detail="Test 5 ve 6" done={false} onToggle={() => {}} />
        <WorkCard subject="Türkçe" title="Paragrafın Ritmi: uzun kitap adı ikinci satıra geçebilir" detail="20 soru" done onToggle={() => {}} />
      </Section>

      <Section title="Widget ve simge">
        <Button label="Widget'a örnek gün yaz" variant="secondary" onPress={() => syncWidget(widgetDays({ trail: WEEKS['Bugün bitti'].map(d => (d.date === TODAY ? { ...d, total: 4, done: 2 } : d)), today: TODAY, waiting: 0, streak: 12 }))} />
        <Button label="Widget'ı boşalt" variant="ghost" onPress={clearWidget} />
        <IconPicker />
      </Section>

      <Section title="Kutlama">
        <Button label="Kutlamayı aç" variant="secondary" onPress={() => setParty(true)} />
        <Celebration visible={party} title="Bugünün izi tamam." message="Günün 3 çalışmasının hepsi bitti." onClose={() => setParty(false)}>
          <WeekTrail days={WEEKS['Bugün bitti']} today={TODAY} tone="onBrand" />
        </Celebration>
      </Section>

      <Section title="Düğmeler">
        <Button label="Ödev ver" />
        <Button label="İkincil" variant="secondary" />
        <Button label="Hayalet" variant="ghost" />
        <Button label="Kalıcı sil" variant="destructive" onPress={() => setDialog(true)} />
        <Button label="Yükleniyor" loading />
      </Section>

      <Section title="Durumlar">
        <View style={styles.row}>
          <Badge label="Onaylandı" tone="success" />
          <Badge label="Bekliyor" tone="warning" />
          <Badge label="Geri gönderildi" tone="destructive" />
          <Badge label="Yeni" tone="info" />
          <Badge label="Arşiv" tone="neutral" />
          <CountBadge count={128} label="onay bekliyor" />
        </View>
        <Banner tone="warning" message="Bağlantı yok. 2 işlem bağlantı gelince gönderilecek." />
        <Banner tone="info" title="Bakım" message="Bu gece 02:00–02:30 arası kısa bakım." action={{ label: 'Ayrıntı', onPress: () => {} }} />
        <Button label="Toast: geri al" variant="secondary" onPress={() => toast.undo('Ödev silindi', () => toast.success('Geri alındı'))} />
      </Section>

      <Section title="Form">
        <TextField label="Öğrenci adı" value="" onChangeText={() => {}} placeholder="Ad Soyad" />
        <SearchBar value={q} onChange={setQ} placeholder="Öğrenci, ödev, kitap ara" />
        <PinInput label="PIN" value={pin} onChange={setPin} />
        <Select
          label="Sınav"
          value={exam}
          onChange={setExam}
          options={[
            { value: 'lgs', label: 'LGS' },
            { value: 'tyt', label: 'TYT', description: 'Temel yeterlilik' },
            { value: 'ayt', label: 'AYT' },
          ]}
        />
        <Chips
          label="Filtre"
          value={chip}
          onChange={setChip}
          allowClear
          options={[
            { value: 'tyt', label: 'TYT' },
            { value: 'geride', label: 'Geride' },
            { value: 'arsiv', label: 'Arşiv' },
          ]}
        />
        <SegmentedControl
          label="Öğrenci bölümleri"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'genel', label: 'Genel' },
            { value: 'odev', label: 'Ödevler' },
            { value: 'kitap', label: 'Kitaplar' },
          ]}
        />
        <Stepper steps={['Bilgiler', 'Sınav ve hedef', 'Giriş bilgisi', 'Paylaş']} current={1} />
        <Button label="Sheet aç" variant="secondary" onPress={() => setSheet(true)} />
      </Section>

      <Section title="Liste">
        <Card padded={false}>
          <SwipeableRow
            label="Ayşe Yılmaz"
            actions={[
              { label: 'Ödev ver', onPress: () => toast.success('Ödev ver') },
              { label: 'Arşivle', tone: 'destructive', onPress: () => toast.success('Arşivle') },
            ]}
          >
            <ListRow title="Ayşe Yılmaz" subtitle="TYT · son giriş bugün" leading={<Avatar name="Ayşe Yılmaz" />} onPress={() => {}} />
          </SwipeableRow>
          <ListRow title="İsmail Şahin" subtitle="LGS · 3 gündür giriş yok" leading={<Avatar name="İsmail Şahin" />} trailing={<ProgressRing value={0.42} size={40} stroke={4} label="Haftalık ilerleme" />} />
        </Card>
        <SkeletonList rows={2} />
      </Section>

      <Section title="Veri">
        <StatRow>
          <StatCard label="Tamamlanma" value="%78" hint="+6 geçen hafta" tone="success" />
          <StatCard label="Aktif öğrenci" value="24" />
        </StatRow>
        <ProgressBar value={0.65} label="Bu hafta" />
        <View style={styles.row}>
          <ProgressRing value={1} label="Tamamlandı" />
          <Sparkline values={[3, 5, 4, 7, 6, 9, 8]} label="Son 7 gün teslim: 3, 5, 4, 7, 6, 9, 8" />
        </View>
        <BarChart values={[40, 55, 48, 62, 70, 66, 74, 81]} label="Son 8 hafta tamamlanma yüzdesi" />
      </Section>

      <Section title="Boş ve hata">
        <Card>
          <EmptyState
            icon={{ ios: 'person.2', android: 'group' }}
            title="Henüz öğrenciniz yok"
            description="İlk öğrencinizi ekleyin; giriş bilgisi otomatik üretilir."
            action={{ label: 'Öğrenci ekle', onPress: () => {} }}
          />
        </Card>
        <Card>
          <ErrorState onRetry={() => toast.success('Yeniden denendi')} />
        </Card>
      </Section>

      <Sheet visible={sheet} onClose={() => setSheet(false)} title="Ödev ver">
        <Text tone="muted">Sheet içeriği: adım adım formlar burada açılır.</Text>
        <Button label="Tamam" onPress={() => setSheet(false)} />
      </Sheet>
      <Dialog
        visible={dialog}
        title="Öğrenciyi kalıcı sil"
        message="Tüm ödev ve notlar silinir. Bu işlem geri alınamaz."
        confirmLabel="Kalıcı sil"
        destructive
        confirmText="SİL"
        onCancel={() => setDialog(false)}
        onConfirm={() => {
          setDialog(false)
          toast.success('Silindi (galeri)')
        }}
      />
    </Screen>
  )
}

const styles = StyleSheet.create({
  section: { gap: space[3], marginTop: space[4] },
  label: { fontWeight: '700', letterSpacing: 0.5 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], alignItems: 'center' },
})
