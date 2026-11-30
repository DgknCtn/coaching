import { RoleTabs, type TabDef } from '@/features/role-tabs'

const TABS: TabDef[] = [
  { name: 'bugun', title: 'Bugün', icon: { ios: 'sun.max', android: 'today' } },
  { name: 'ogrenciler', title: 'Öğrenciler', icon: { ios: 'person.2', android: 'group' } },
  { name: 'onaylar', title: 'Onaylar', icon: { ios: 'checkmark.circle', android: 'task_alt' } },
  { name: 'takvim', title: 'Takvim', icon: { ios: 'calendar', android: 'calendar_month' } },
  { name: 'daha', title: 'Daha', icon: { ios: 'ellipsis.circle', android: 'more_horiz' } },
]

export default function Layout() {
  return <RoleTabs tabs={TABS} />
}
