import { useState } from 'react'
import { router } from 'expo-router'

import { useBookableServices, useCreateAdhoc } from '@/teacher/session-queries'
import { WhenPicker } from '@/teacher/when-picker'
import { wallToIso } from '@/teacher/when'
import { BackLink } from '@/ui/back-link'
import { Button } from '@/ui/button'
import { Chips } from '@/ui/chips'
import { EmptyState } from '@/ui/empty-state'
import { Screen } from '@/ui/screen'
import { Select } from '@/ui/select'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { toast } from '@/ui/toast'
import { queryFallback } from '@/ui/query-fallback'

// DERS EKLE (mobile-app-plan §5.6) — web "Oturum ekle / Ek ders ekle" ile
// aynı RPC (create_adhoc_session) ve aynı kural (@iz/shared). Ritimden
// üretilen dersler zaten takvimde; bu ekran takvim DIŞI oturum içindir.
type Mode = 'session' | 'extra'

export default function AddSession() {
  const services = useBookableServices(true)
  const fb = queryFallback(services, { what: 'Hizmet listesi' })
  const create = useCreateAdhoc()
  const [serviceId, setServiceId] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('session')
  const [day, setDay] = useState<string | null>(null)
  const [time, setTime] = useState('')
  const [duration, setDuration] = useState('')
  const [note, setNote] = useState('')

  const list = services.data ?? []
  const svc = list.find(s => s.id === serviceId)
  const iso = day ? wallToIso(day, time) : null
  const durationNum = duration.trim() ? Number(duration) : null
  const durationBad = durationNum !== null && (!Number.isInteger(durationNum) || durationNum < 5 || durationNum > 600)

  const submit = () => {
    if (!svc || !iso) return
    create.mutate(
      { studentId: svc.studentId, serviceId: svc.id, plannedAtIso: iso, isExtra: mode === 'extra', durationMinutes: durationNum, note },
      {
        onSuccess: () => {
          toast.success(mode === 'extra' ? 'Ek ders eklendi.' : 'Oturum eklendi.')
          router.back()
        },
      }
    )
  }

  return (
    <Screen>
      <BackLink label="Görüşmeler" />
      <Text variant="heading" accessibilityRole="header">
        Ders ekle
      </Text>
      {fb ? (
        fb
      ) : list.length === 0 ? (
        <EmptyState
          icon={{ ios: 'calendar.badge.plus', android: 'event' }}
          title="Ders eklenecek hizmet yok"
          description="Önce öğrenciye birebir bir hizmet tanımlayın (web panelinde öğrenci → Dersler ve görüşmeler). Grup dersine elle oturum eklenmez."
        />
      ) : (
        <>
          <Select
            label="Öğrenci ve hizmet"
            options={list.map(s => ({ value: s.id, label: s.studentName, description: s.label }))}
            value={serviceId}
            onChange={setServiceId}
            placeholder="Öğrenci seçin"
          />
          <Chips
            label="Tür"
            options={[
              { value: 'session', label: 'Oturum' },
              { value: 'extra', label: 'Ek ders' },
            ]}
            value={mode}
            onChange={v => v && setMode(v)}
          />
          <Text variant="caption" tone="muted">
            {mode === 'extra'
              ? 'Ek ders, öğrencinin ek ders ücretiyle (ders başı modelde aynı birim ücretiyle) hesaplanır. Ücret ders Yapıldı işaretlenince oluşur.'
              : 'Takvim dışı oturum (esnek ritim). Geçmiş bir tarih de girilebilir; ardından Yapıldı işaretleyin.'}
          </Text>
          <WhenPicker day={day} time={time} onDay={setDay} onTime={setTime} />
          <TextField
            label="Süre (dk, isteğe bağlı)"
            value={duration}
            onChangeText={setDuration}
            keyboardType="number-pad"
            maxLength={3}
            error={durationBad ? 'Süre 5 ile 600 dakika arasında olmalı.' : null}
          />
          <TextField label="Not (isteğe bağlı)" value={note} onChangeText={setNote} maxLength={500} />
          <Button label={mode === 'extra' ? 'Ek dersi ekle' : 'Oturumu ekle'} disabled={!svc || !iso || durationBad} loading={create.isPending} onPress={submit} />
        </>
      )}
    </Screen>
  )
}
