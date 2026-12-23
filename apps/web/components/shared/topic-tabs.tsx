import { TERMS } from '@iz/shared/terms'
import { LinkTabs } from '@/components/shared/link-tabs'

/** "Kitaplar ve konular" başlığının üç sayfası (web-ux-plan §2.5 O5). */
export function TopicTabs({ active }: { active: 'kitaplar' | 'konular' | 'unutulan' }) {
  return (
    <LinkTabs
      ariaLabel="Kitaplar ve konular bölümleri"
      activeKey={active}
      tabs={[
        { key: 'kitaplar', label: 'Kitaplarım', href: '/student/kitaplar' },
        { key: 'konular', label: TERMS.myTopicFlow, href: '/student/curriculum' },
        { key: 'unutulan', label: TERMS.forgotten, href: '/student/review' },
      ]}
    />
  )
}
