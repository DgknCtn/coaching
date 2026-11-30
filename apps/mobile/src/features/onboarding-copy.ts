import type { SymbolViewProps } from 'expo-symbols'
import type { OnboardingRole } from '@/lib/onboarding'

// TANITIM METİNLERİ (docs/mobile-plan.md §5.3). Satış, fiyat ya da plan
// ifadesi yok (Apple 3.1.1; apps/web/tests/mobile-store-copy.test.ts).

export type Slide = { icon: SymbolViewProps['name']; title: string; body: string }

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
      icon: { ios: 'calendar', android: 'calendar_today' },
      title: 'Öğrencilerinizin haftası tek ekranda',
      body: 'Kim ödevini bitirdi, kim geride kaldı, bugün kiminle dersiniz var; hepsi Bugün sekmesinde.',
    },
    {
      icon: { ios: 'book', android: 'menu_book' },
      title: 'Ödevi kitaptan, sayfasıyla verin',
      body: 'Kitabı seçin, sayfa aralığını yazın, yayımlayın. Öğrenciniz anında görür.',
    },
    {
      icon: { ios: 'checkmark.circle', android: 'task_alt' },
      title: 'Onaylar cebinizde',
      body: 'Teslim edilen ödevi bildirimden açın, tek dokunuşla onaylayın.',
    },
  ],
  student: [
    {
      icon: { ios: 'calendar', android: 'calendar_today' },
      title: 'Haftan seni bekliyor',
      body: "Bu hafta ne çalışacağın Haftam'da, gün gün.",
    },
    {
      icon: { ios: 'camera', android: 'photo_camera' },
      title: 'Yanlışını kaybetme',
      body: "Yapamadığın sorunun fotoğrafını çek, Hata Defteri'ne ekle, zamanı gelince tekrar et.",
    },
    {
      icon: { ios: 'checkmark.circle', android: 'task_alt' },
      title: 'Bitirdiğini işaretle',
      body: 'Öğretmenin teslimini görür, geri bildirim gelince haber veririz.',
    },
  ],
  parent: [
    {
      icon: { ios: 'eye', android: 'visibility' },
      title: 'Çocuğunuzun haftası, şeffaf',
      body: 'Ödevler, ilerleme ve öğretmen notları; yalnız sizin görmeniz gerekenler.',
    },
    {
      icon: { ios: 'list.bullet.rectangle', android: 'receipt_long' },
      title: 'Ödemeleri kolay takip edin',
      body: 'Ders ödemelerini görün, yaptığınız ödemeyi öğretmeninize bildirin.',
    },
  ],
}
