import { RoleTabs, type TabDef } from '@/features/role-tabs'

const TABS: TabDef[] = [
  { name: 'bugun', title: 'Bugün', icon: { ios: 'sun.max', android: 'today' } },
  { name: 'ogrenciler', title: 'Öğrenciler', icon: { ios: 'person.2', android: 'group' } },
  { name: 'onaylar', title: 'Onaylar', icon: { ios: 'checkmark.circle', android: 'task_alt' } },
  { name: 'takvim', title: 'Takvim', icon: { ios: 'calendar', android: 'calendar_month' } },
  { name: 'ogrenci', title: 'Öğrenci', icon: { ios: 'person', android: 'person' }, hidden: true },
  { name: 'odev-ver', title: 'Ödev ver', icon: { ios: 'plus', android: 'add' }, hidden: true },
  { name: 'ogrenci-erisim', title: 'Giriş ve davet', icon: { ios: 'key', android: 'key' }, hidden: true },
  { name: 'ayarlar', title: 'Ayarlar', icon: { ios: 'gearshape', android: 'settings' }, hidden: true },
  { name: 'hesap-veri', title: 'Hesap ve veri', icon: { ios: 'trash', android: 'delete' }, hidden: true },
  { name: 'donemler', title: 'Dönemler', icon: { ios: 'calendar', android: 'date_range' }, hidden: true },
  { name: 'destek', title: 'Destek', icon: { ios: 'questionmark.bubble', android: 'support_agent' }, hidden: true },
  { name: 'destek-talep', title: 'Talep', icon: { ios: 'bubble.left', android: 'chat' }, hidden: true },
  { name: 'hesap', title: 'Hesap', icon: { ios: 'person.crop.circle', android: 'account_circle' }, hidden: true },
  { name: 'daha', title: 'Daha', icon: { ios: 'ellipsis.circle', android: 'more_horiz' } },
]

export default function Layout() {
  return <RoleTabs tabs={TABS} />
}
