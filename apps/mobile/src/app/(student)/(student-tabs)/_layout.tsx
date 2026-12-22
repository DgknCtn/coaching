import { RoleTabs } from '@/features/role-tabs'

// Panele girişte açılan sekme. Belirtilmezse dosya sırasından biri seçilir
// (simülatörde öğretmen girişi 'Daha' ile açıldı).
export const unstable_settings = { anchor: 'haftam' }

export default function Layout() {
  return <RoleTabs panel="student" />
}
