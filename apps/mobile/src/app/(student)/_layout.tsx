import { RoleTabs, type TabDef } from '@/features/role-tabs'
import { useOutboxSync } from '@/student/outbox-sync'
import { useStudent } from '@/student/use-student'

// Panele girişte açılan sekme. Belirtilmezse sekme yönlendiricisi dosya
// sırasından birini seçiyordu (simülatörde öğretmen girişi 'Daha' ile açıldı).
export const unstable_settings = { anchor: 'haftam' }

const TABS: TabDef[] = [
  { name: 'haftam', title: 'Haftam', icon: { ios: 'calendar', android: 'calendar_today' } },
  { name: 'odevler', title: 'Ödevler', icon: { ios: 'checklist', android: 'checklist' } },
  { name: 'hata-defteri', title: 'Hata Defteri', icon: { ios: 'camera', android: 'photo_camera' } },
  { name: 'kitaplarim', title: 'Kitaplarım', icon: { ios: 'books.vertical', android: 'menu_book' } },
  { name: 'hata-yeni', title: 'Hata ekle', icon: { ios: 'plus', android: 'add' }, hidden: true },
  { name: 'hata-tekrar', title: 'Tekrar', icon: { ios: 'arrow.clockwise', android: 'refresh' }, hidden: true },
  { name: 'soru', title: 'Soru Takibim', icon: { ios: 'number', android: 'tag' }, hidden: true },
  { name: 'kitap', title: 'Kitap', icon: { ios: 'book', android: 'menu_book' }, hidden: true },
  { name: 'mufredat', title: 'Akademik Akışım', icon: { ios: 'calendar', android: 'date_range' }, hidden: true },
  { name: 'tekrar-havuzu', title: 'Tekrar', icon: { ios: 'arrow.triangle.2.circlepath', android: 'autorenew' }, hidden: true },
  { name: 'hesabimi-sil', title: 'Hesabımı sil', icon: { ios: 'trash', android: 'delete' }, hidden: true },
  { name: 'bildirimler', title: 'Bildirimler', icon: { ios: 'bell', android: 'notifications' }, hidden: true },
  { name: 'profil', title: 'Profil', icon: { ios: 'person.crop.circle', android: 'account_circle' } },
]

export default function Layout() {
  // Çevrimdışı kuyruk: açılışta, bağlantı gelince, uygulama öne gelince boşalır.
  useOutboxSync(useStudent().data?.studentId)
  return <RoleTabs tabs={TABS} />
}
