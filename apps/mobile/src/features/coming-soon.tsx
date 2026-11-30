import type { SymbolViewProps } from 'expo-symbols'
import { EmptyState } from '@/ui/empty-state'
import { Screen } from '@/ui/screen'

// F1 iskeleti: sekme yerinde, içerik sonraki fazda (docs/mobile-plan.md §8).
export function ComingSoon({ icon, title, phase }: { icon: SymbolViewProps['name']; title: string; phase: string }) {
  return (
    <Screen scroll={false}>
      <EmptyState icon={icon} title={title} description={`Bu ekran hazırlanıyor (${phase}).`} />
    </Screen>
  )
}
