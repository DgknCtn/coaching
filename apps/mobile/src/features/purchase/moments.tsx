import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { useQuery } from '@tanstack/react-query'

import { formatDateTr } from '@iz/shared/format'
import type { PurchaseState } from '@iz/shared/license-packages'
import { usePref } from '@/features/first-run'
import { prefs } from '@/lib/prefs'
import { supabase } from '@/lib/supabase'
import { useTeacher } from '@/teacher/use-teacher'
import { space } from '@/theme/tokens'
import { Banner } from '@/ui/banner'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { Text } from '@/ui/text'
import { canBuy, usePurchaseState } from './queries'

// PLANIN HATIRLATILDIĞI İKİ AN (docs/mobil-ux-plan.md §9.3). İkisi de yalnız
// sahibe ve mağaza satışı açıkken; pencere açılmaz, iş engellenmez.

const DAY = 86_400_000
const openPlan = () => router.push('/planim')

function useOwnerState() {
  const t = useTeacher()
  const id = t?.role === 'owner' ? t.workspaceId : undefined
  return { id, state: usePurchaseState(id).data ?? null }
}

/** 7 günlük denemenin 5. gününden bitişine kadar. */
export function trialEnding(s: PurchaseState | null, now = Date.now()): boolean {
  if (!s || s.store || s.plan !== 'trial' || !s.trialEndsAt) return false
  const left = Date.parse(s.trialEndsAt) - now
  return left > 0 && left <= 3 * DAY
}

/** Yeni öğrenci için yer kalmadı ve satın alınabilecek plan var. */
export const limitReached = (s: PurchaseState | null) => !!s && s.studentLimit !== null && s.activeStudents >= s.studentLimit && canBuy(s)

export function StudentLimitCard() {
  const { state } = useOwnerState()
  if (!limitReached(state)) return null
  return (
    <Banner
      tone="warning"
      title={`Öğrenci sınırınız doldu (${state!.studentLimit})`}
      message="Yeni öğrenci için daha büyük bir plan seçin ya da kullanmadığınız bir öğrenciyi arşivleyin."
      action={{ label: 'Planlara bak', onPress: openPlan }}
    />
  )
}

export function TrialEndingCard() {
  const { id, state } = useOwnerState()
  const [hidden, setHidden] = usePref(prefs.planCardHidden)
  const show = hidden === false && trialEnding(state)
  // Değerini görmeden sorulmaz: en az bir onaylı çalışma.
  const approved = useQuery({
    queryKey: ['purchase', 'approved', id],
    enabled: show,
    queryFn: async () => {
      const { data, error } = await supabase.from('homework_items').select('id').eq('workspace_id', id!).eq('status', 'completed').limit(1)
      if (error) throw error
      return data.length > 0
    },
  })
  if (!show || !approved.data) return null
  return (
    <Card style={styles.card}>
      <Text variant="title" accessibilityRole="header">
        Denemeniz {formatDateTr(state!.trialEndsAt!)} tarihinde bitiyor
      </Text>
      <Text tone="muted">Verileriniz silinmez. Kesintisiz devam etmek için şimdiden plan seçebilirsiniz.</Text>
      <View style={styles.row}>
        <Button label="Planlara bak" style={styles.flex} onPress={openPlan} />
        <Button
          label="Kapat"
          variant="secondary"
          onPress={() => {
            setHidden(true)
            void prefs.setPlanCardHidden(true)
          }}
        />
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({ card: { gap: space[2] }, row: { flexDirection: 'row', gap: space[2] }, flex: { flex: 1 } })
