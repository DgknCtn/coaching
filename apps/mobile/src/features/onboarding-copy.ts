import type { SymbolViewProps } from 'expo-symbols'
import type { OnboardingRole } from '@/lib/onboarding'

// TANITIM METİNLERİ (docs/mobile-plan.md §5.3). Satış, fiyat ya da plan
// ifadesi yok (Apple 3.1.1; apps/web/tests/mobile-store-copy.test.ts).

export type Slide = {
  icon: SymbolViewProps['name']
  title: string
  body: string
  /** Kısa madde listesi (en çok 3); yalnız uygulamada gerçekten olan özellikler. */
  points?: string[]
}

export const ROLES: Array<{ role: OnboardingRole; title: string; body: string; icon: SymbolViewProps['name'] }> = [
  {
    role: 'teacher',
    title: 'Öğretmenim / Koçum',
    body: 'Öğrencilerimi, ödevleri ve görüşmeleri takip ediyorum.',
    icon: { ios: 'person.crop.rectangle.stack', android: 'co_present' },
  },
  {
    role: 'student',
    title: 'Öğrenciyim',
    body: 'Haftamı, ödevlerimi ve hata defterimi görmek istiyorum.',
    icon: { ios: 'graduationcap', android: 'school' },
  },
  {
    role: 'parent',
    title: 'Veliyim',
    body: 'Çocuğumun haftasını ve ilerlemesini takip ediyorum.',
    icon: { ios: 'figure.2.and.child.holdinghands', android: 'family_restroom' },
  },
]

export const SLIDES: Record<OnboardingRole, Slide[]> = {
  teacher: [
    {
      icon: { ios: 'sun.max', android: 'today' },
      title: 'Öğrencilerinizin haftası tek ekranda',
      body: 'Bugün sekmesi sabah ilk bakacağınız yer.',
      points: ['Kim yolunda, kim geride: durum etiketleri', 'Bugünün dersleri ve onay bekleyen teslimler', 'Dikkat isteyen öğrenciler ayrı bir listede'],
    },
    {
      icon: { ios: 'book', android: 'menu_book' },
      title: 'Ödevi kitaptan, sayfasıyla verin',
      body: 'Öğrencinin kitaplarından sayfa sayfa seçin, teslim gününü belirleyin.',
      points: ['Öğrencilerin kendi kitap ve yayınları', 'Teslim günü ve öğrenciye not', 'Yayımlayınca öğrenciniz hemen görür'],
    },
    {
      icon: { ios: 'checkmark.circle', android: 'task_alt' },
      title: 'Onaylar cebinizde',
      body: 'Teslim gelince haber verilir; bildirimden açıp karar verirsiniz.',
      points: ['Tek dokunuşla onay', 'Eksik olanı geri gönderme; isterseniz notla', 'Öğrenciniz notunuzu ödevin üstünde görür'],
    },
    {
      icon: { ios: 'calendar', android: 'calendar_month' },
      title: 'Dersler ve ödemeler düzenli',
      body: 'Takvim ve finans aynı yerde, öğrenci öğrenci.',
      points: ['Ders ekleme, saat değiştirme, iptal', 'Ders ücretleri, bakiyeler ve tahsilatlar', 'Veli ödemesini bildirince size haber gelir'],
    },
    {
      icon: { ios: 'person.2', android: 'group' },
      title: 'Öğrenci ve veli de içeride',
      body: 'Girişlerini siz verirsiniz: kullanıcı adı ve 6 haneli PIN. E-posta gerekmez.',
      points: ['Öğrenci haftasını, ödevlerini ve hata defterini görür', 'Veli yalnız izler; haftalık özeti bildirimle alır', 'PIN unutulursa yenisini siz verirsiniz'],
    },
    {
      icon: { ios: 'key', android: 'key' },
      title: 'Hesabınızla giriş yapın',
      body: 'Öğretmen ve koçlar İZ hesaplarının e-posta ve şifresiyle girer. Öğrencileriniz ve veliler için hesapları uygulamadan siz açarsınız.',
    },
  ],
  student: [
    {
      icon: { ios: 'calendar', android: 'calendar_today' },
      title: 'Haftan seni bekliyor',
      body: "Bu hafta ne çalışacağın Haftam'da, gün gün.",
      points: ['Öğretmeninin verdiği ödevler ve kitap sayfaları', 'Kendi çalışmalarını da ekleyebilirsin', 'Hangi günü ne kadar doldurduğunu görürsün'],
    },
    {
      icon: { ios: 'checklist', android: 'checklist' },
      title: 'Bitirdiğini işaretle',
      body: 'Bitirdiğin sayfayı onaya gönder; öğretmenin onaylayınca haber verilir.',
      points: ['Geri gönderilen ödevde öğretmeninin notu', 'Yanlışlıkla gönderdiysen geri alabilirsin'],
    },
    {
      icon: { ios: 'camera', android: 'photo_camera' },
      title: 'Yanlışını kaybetme',
      body: "Yapamadığın sorunun fotoğrafını çek, Hata Defteri'ne ekle.",
      points: ['Neden yanlış yaptığını not et', 'Soru, zamanı gelince tekrar karşına çıkar', 'Öğrendikçe tekrarlar seyrekleşir'],
    },
    {
      icon: { ios: 'wifi.slash', android: 'wifi_off' },
      title: 'İnternet yokken de',
      body: 'İşaretlediklerin ve eklediğin hatalar telefonunda saklanır, internet gelince kendiliğinden gönderilir.',
    },
  ],
  parent: [
    {
      icon: { ios: 'eye', android: 'visibility' },
      title: 'Çocuğunuzun haftası, şeffaf',
      body: 'Ödevler, teslimler ve dersler tek yerde.',
      points: ['Bu hafta ne kadar çalıştı, ne kaldı', 'Öğretmenin onayladığı teslimler'],
    },
    {
      icon: { ios: 'books.vertical', android: 'menu_book' },
      title: 'Kitap ilerlemesi',
      body: 'Hangi kitapta nerede olduğunu sayfa sayfa görün.',
    },
    {
      icon: { ios: 'list.bullet.rectangle', android: 'receipt_long' },
      title: 'Ders ödemelerini takip edin',
      body: 'Ders ücretlerini ve bakiyeyi görün, yaptığınız ödemeyi öğretmeninize bildirin.',
    },
    {
      icon: { ios: 'bell', android: 'notifications' },
      title: 'Haftalık özet size gelsin',
      body: 'Hafta sonunda kısa bir özet bildirimi alırsınız. Burada yalnız izlersiniz; hiçbir şey değiştirilmez.',
    },
  ],
}
