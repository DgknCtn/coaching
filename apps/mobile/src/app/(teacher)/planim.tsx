import { router } from 'expo-router'

import { PlanScreen } from '@/features/purchase/plan-screen'
import { useTeacher } from '@/teacher/use-teacher'
import { Screen } from '@/ui/screen'
import { toast } from '@/ui/toast'

export default function MyPlan() {
  const t = useTeacher()
  return (
    <Screen>
      {t?.role === 'owner' ? (
        <PlanScreen
          workspaceId={t.workspaceId}
          onActive={() => {
            toast.success('Planınız açıldı.')
            router.back()
          }}
        />
      ) : null}
    </Screen>
  )
}
