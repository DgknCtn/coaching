import { RoleTabs, type TabDef } from '@/features/role-tabs'

// Panele girişte açılan sekme. Belirtilmezse sekme yönlendiricisi dosya
// sırasından birini seçiyordu (simülatörde öğretmen girişi 'Daha' ile açıldı).
export const unstable_settings = { anchor: 'bugun' }

const TABS: TabDef[] = [
  { name: 'bugun', title: 'Bugün', icon: { ios: 'sun.max', android: 'today' } },
  { name: 'ogrenciler', title: 'Öğrenciler', icon: { ios: 'person.2', android: 'group' } },
  { name: 'onaylar', title: 'Onaylar', icon: { ios: 'checkmark.circle', android: 'task_alt' } },
  { name: 'takvim', title: 'Takvim', icon: { ios: 'calendar', android: 'calendar_month' } },
  { name: 'ogrenci', title: 'Öğrenci', icon: { ios: 'person', android: 'person' }, hidden: true },
  { name: 'ogrenci-duzenle', title: 'Öğrenci bilgileri', icon: { ios: 'person.badge.plus', android: 'person_add' }, hidden: true },
  { name: 'ders-ekle', title: 'Ders ekle', icon: { ios: 'calendar.badge.plus', android: 'event' }, hidden: true },
  { name: 'odev-ver', title: 'Ödev ver', icon: { ios: 'plus', android: 'add' }, hidden: true },
  { name: 'ogrenci-erisim', title: 'Giriş bilgileri', icon: { ios: 'key', android: 'key' }, hidden: true },
  { name: 'ayarlar', title: 'Ayarlar', icon: { ios: 'gearshape', android: 'settings' }, hidden: true },
  { name: 'hesap-veri', title: 'Hesap ve veri', icon: { ios: 'trash', android: 'delete' }, hidden: true },
  { name: 'donemler', title: 'Dönemler', icon: { ios: 'calendar', android: 'date_range' }, hidden: true },
  { name: 'destek', title: 'Destek', icon: { ios: 'questionmark.bubble', android: 'support_agent' }, hidden: true },
  { name: 'destek-talep', title: 'Talep', icon: { ios: 'bubble.left', android: 'chat' }, hidden: true },
  { name: 'hesap', title: 'Hesap', icon: { ios: 'person.crop.circle', android: 'account_circle' }, hidden: true },
  { name: 'ai-ozet', title: 'Yapay zekâ özeti', icon: { ios: 'sparkles', android: 'auto_awesome' }, hidden: true },
  { name: 'finans', title: 'Finans', icon: { ios: 'banknote', android: 'payments' }, hidden: true },
  { name: 'finans-ogrenci', title: 'Öğrenci finansı', icon: { ios: 'banknote', android: 'payments' }, hidden: true },
  { name: 'kitaplar', title: 'Kitaplar', icon: { ios: 'books.vertical', android: 'library_books' }, hidden: true },
  { name: 'kitap-ata', title: 'Kitap ata', icon: { ios: 'book', android: 'book' }, hidden: true },
  { name: 'ogrenci-mufredat', title: 'Akademik akış', icon: { ios: 'list.number', android: 'format_list_numbered' }, hidden: true },
  { name: 'guvenlik', title: 'Hesap hareketleri', icon: { ios: 'lock.shield', android: 'shield' }, hidden: true },
  { name: 'hesabimi-sil', title: 'Hesabımı sil', icon: { ios: 'trash', android: 'delete' }, hidden: true },
  { name: 'bildirimler', title: 'Bildirimler', icon: { ios: 'bell', android: 'notifications' }, hidden: true },
  { name: 'daha', title: 'Daha', icon: { ios: 'ellipsis.circle', android: 'more_horiz' } },
]

export default function Layout() {
  return <RoleTabs tabs={TABS} />
}
