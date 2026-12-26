import { TERMS } from '@iz/shared/terms'
import type { AndroidSymbol, SFSymbol } from 'expo-symbols'

// HER ROLÜN EKRANLARI TEK YERDE (docs/mobil-ux-plan.md §10). Yerleşimler
// (role-tabs, role-stack) buradan çizer, bildirim yönlendirmesi (lib/open-route)
// sekme kökünü buradan tanır. Dosyalarla eşleşmeyi
// apps/web/tests/mobile-panel-routes.test.ts denetler.
//
// Sekme adı en çok 10 karakter: beş sekmede ve büyük yazıda uzunu kesiliyor
// ("Hata Deft…"); sayfanın kendi başlığı tam adı söyler. Android en çok beş
// sekme gösterir.

export type TabDef = {
  name: string
  title: string
  icon: { ios: SFSymbol; iosSelected: SFSymbol; android: AndroidSymbol }
}

export type Panel = 'teacher' | 'student' | 'parent' | 'admin'

export const TABS: Record<Panel, TabDef[]> = {
  teacher: [
    { name: 'bugun', title: 'Bugün', icon: { ios: 'sun.max', iosSelected: 'sun.max.fill', android: 'today' } },
    { name: 'ogrenciler', title: 'Öğrenciler', icon: { ios: 'person.2', iosSelected: 'person.2.fill', android: 'group' } },
    { name: 'onaylar', title: 'Onaylar', icon: { ios: 'checkmark.circle', iosSelected: 'checkmark.circle.fill', android: 'task_alt' } },
    { name: 'takvim', title: 'Takvim', icon: { ios: 'calendar', iosSelected: 'calendar', android: 'calendar_month' } },
    { name: 'daha', title: 'Daha', icon: { ios: 'ellipsis.circle', iosSelected: 'ellipsis.circle.fill', android: 'more_horiz' } },
  ],
  student: [
    { name: 'haftam', title: 'Haftam', icon: { ios: 'calendar', iosSelected: 'calendar', android: 'calendar_today' } },
    { name: 'odevler', title: 'Ödevler', icon: { ios: 'checklist', iosSelected: 'checklist', android: 'checklist' } },
    { name: 'hata-defteri', title: 'Hatalar', icon: { ios: 'camera', iosSelected: 'camera.fill', android: 'photo_camera' } },
    { name: 'kitaplarim', title: 'Kitaplarım', icon: { ios: 'books.vertical', iosSelected: 'books.vertical.fill', android: 'menu_book' } },
    { name: 'profil', title: 'Ben', icon: { ios: 'person.crop.circle', iosSelected: 'person.crop.circle.fill', android: 'account_circle' } },
  ],
  parent: [
    { name: 'ozet', title: 'Özet', icon: { ios: 'chart.bar', iosSelected: 'chart.bar.fill', android: 'insights' } },
    { name: 'kitaplar', title: 'Kitaplar', icon: { ios: 'books.vertical', iosSelected: 'books.vertical.fill', android: 'menu_book' } },
    { name: 'odemeler', title: 'Ödemeler', icon: { ios: 'list.bullet.rectangle', iosSelected: 'list.bullet.rectangle.fill', android: 'receipt_long' } },
    { name: 'hesap', title: 'Hesap', icon: { ios: 'person.crop.circle', iosSelected: 'person.crop.circle.fill', android: 'account_circle' } },
  ],
  admin: [
    { name: 'panel', title: 'Panel', icon: { ios: 'gauge.with.dots.needle.33percent', iosSelected: 'gauge.with.dots.needle.33percent', android: 'monitoring' } },
    { name: 'musteriler', title: 'Müşteriler', icon: { ios: 'building.2', iosSelected: 'building.2.fill', android: 'domain' } },
    { name: 'talepler', title: 'Talepler', icon: { ios: 'bubble.left.and.bubble.right', iosSelected: 'bubble.left.and.bubble.right.fill', android: 'forum' } },
    { name: 'kullanicilar', title: 'Kişiler', icon: { ios: 'person.3', iosSelected: 'person.3.fill', android: 'group' } },
    { name: 'daha', title: 'Daha', icon: { ios: 'ellipsis.circle', iosSelected: 'ellipsis.circle.fill', android: 'more_horiz' } },
  ],
}

/**
 * Sekmelerin üstünde açılan ekran; `title` yerel başlıkta görünür. Adı
 * değişen kayıtta (öğrenci, kitap, talep) ad içerikte büyük yazılır, başlık
 * türünü söyler.
 *
 * `form`: kaydedince kapanan ekran; iOS'ta alttan açılır, solda "Vazgeç"
 * vardır. Kayıttan sonra açık kalan ekran (Kitap ata, Soru Takibim) form
 * değildir: orada "Vazgeç" kaydedileni geri alacakmış gibi okunurdu.
 */
export type DetailDef = { name: string; title: string; form?: boolean }

export const DETAILS: Record<Panel, DetailDef[]> = {
  teacher: [
    { name: 'ogrenci', title: 'Öğrenci' },
    { name: 'ogrenci-duzenle', title: 'Öğrenci ekle', form: true },
    { name: 'ders-ekle', title: 'Ders ekle', form: true },
    { name: 'odev-ver', title: 'Ödev ver', form: true },
    { name: 'ogrenci-erisim', title: 'Giriş bilgileri' },
    { name: 'kurulum', title: 'İlk hafta' },
    { name: 'ogrenci-mufredat', title: TERMS.topicFlow },
    { name: 'kitap-ata', title: 'Kitap ata' },
    { name: 'ai-ozet', title: 'Yapay zekâ özeti' },
    { name: 'kitaplar', title: 'Kitaplar' },
    { name: 'donemler', title: 'Dönemler' },
    { name: 'finans', title: 'Finans' },
    { name: 'finans-ogrenci', title: 'Öğrenci finansı' },
    { name: 'planim', title: 'Planım' },
    { name: 'destek', title: 'Destek' },
    { name: 'destek-talep', title: 'Talep' },
    { name: 'ayarlar', title: 'Ayarlar' },
    { name: 'hesap', title: 'Hesap' },
    { name: 'hesap-veri', title: 'Hesap ve veri' },
    { name: 'guvenlik', title: 'Hesap hareketleri' },
    { name: 'bildirimler', title: 'Bildirimler' },
    { name: 'hesabimi-sil', title: 'Hesabımı sil' },
  ],
  student: [
    { name: 'hata-yeni', title: 'Hata ekle', form: true },
    { name: 'hata-tekrar', title: 'Tekrar' },
    { name: 'soru', title: 'Soru Takibim' },
    { name: 'kitap', title: 'Kitap' },
    { name: 'mufredat', title: TERMS.myTopicFlow },
    { name: 'tekrar-havuzu', title: TERMS.forgotten },
    { name: 'hesap', title: 'Hesap ve ayarlar' },
    { name: 'bildirimler', title: 'Bildirimler' },
    { name: 'hesabimi-sil', title: 'Hesabımı sil' },
  ],
  parent: [
    { name: 'veli-kitap', title: 'Kitap' },
    { name: 'bildirimler', title: 'Bildirimler' },
    { name: 'hesabimi-sil', title: 'Hesabımı sil' },
  ],
  admin: [
    { name: 'calisma-alani', title: 'Çalışma alanı' },
    { name: 'talep', title: 'Talep' },
    { name: 'gelir', title: 'Gelir' },
    { name: 'guvenlik', title: 'Güvenlik' },
    { name: 'sistem', title: 'Sistem' },
    { name: 'partnerler', title: 'Partnerler' },
  ],
}
