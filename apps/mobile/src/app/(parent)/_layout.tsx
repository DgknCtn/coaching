import { RoleTabs, type TabDef } from '@/features/role-tabs'

// Panele girişte açılan sekme. Belirtilmezse sekme yönlendiricisi dosya
// sırasından birini seçiyordu (simülatörde öğretmen girişi 'Daha' ile açıldı).
export const unstable_settings = { anchor: 'ozet' }

const TABS: TabDef[] = [
  { name: 'ozet', title: 'Özet', icon: { ios: 'chart.bar', android: 'insights' } },
  { name: 'kitaplar', title: 'Kitaplar', icon: { ios: 'books.vertical', android: 'menu_book' } },
  { name: 'odemeler', title: 'Ödemeler', icon: { ios: 'list.bullet.rectangle', android: 'receipt_long' } },
  { name: 'veli-kitap', title: 'Kitap', icon: { ios: 'book', android: 'menu_book' }, hidden: true },
  { name: 'hesabimi-sil', title: 'Hesabımı sil', icon: { ios: 'trash', android: 'delete' }, hidden: true },
  { name: 'bildirimler', title: 'Bildirimler', icon: { ios: 'bell', android: 'notifications' }, hidden: true },
  { name: 'hesap', title: 'Hesap', icon: { ios: 'person.crop.circle', android: 'account_circle' } },
]

export default function Layout() {
  return <RoleTabs tabs={TABS} />
}
