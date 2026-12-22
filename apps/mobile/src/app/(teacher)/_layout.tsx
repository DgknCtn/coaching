import { RoleStack } from '@/features/role-stack'

// Ayrıntı ekranı doğrudan (bildirimden, bağlantıdan) açılsa da altında
// sekmeler durur: geri düğmesi panele döner.
export const unstable_settings = { anchor: '(teacher-tabs)' }

export default function Layout() {
  return <RoleStack panel="teacher" />
}
