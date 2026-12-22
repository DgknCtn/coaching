import { RoleStack } from '@/features/role-stack'
import { useOutboxSync } from '@/student/outbox-sync'
import { useStudent } from '@/student/use-student'

// Ayrıntı ekranı doğrudan (bildirimden, bağlantıdan) açılsa da altında
// sekmeler durur: geri düğmesi panele döner.
export const unstable_settings = { anchor: '(student-tabs)' }

export default function Layout() {
  // Çevrimdışı kuyruk: açılışta, bağlantı gelince, uygulama öne gelince boşalır.
  useOutboxSync(useStudent().data?.studentId)
  return <RoleStack panel="student" />
}
