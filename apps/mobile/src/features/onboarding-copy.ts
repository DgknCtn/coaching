import type { SymbolViewProps } from 'expo-symbols'
import type { OnboardingRole } from '@/lib/onboarding'

// ROL SEÇİMİ METİNLERİ (docs/mobile-plan.md §5.3). Satış, fiyat ya da plan
// ifadesi yok (Apple 3.1.1; apps/web/tests/mobile-store-copy.test.ts).

export const ROLES: { role: OnboardingRole; title: string; body: string; icon: SymbolViewProps['name'] }[] = [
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
