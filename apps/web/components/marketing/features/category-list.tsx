import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { featuresOf, publicCategories } from '@/lib/features/catalog'
import { CATEGORY_ICON } from './icons'

// ÖZELLİK LİSTESİ (web-ux-plan §3): kısa liste, her büyük özelliğin kendi
// sayfası. Eski /ozellikler#haftam gibi bağlantılar satırına iner.

export function CategoryList() {
  return (
    <ul className="divide-y overflow-hidden rounded-[20px] border bg-card">
      {publicCategories().map(c => {
        const Icon = CATEGORY_ICON[c.icon]
        return (
          <li key={c.id} id={c.slug} className="relative scroll-mt-24 p-5 transition-colors hover:bg-muted/50 md:p-6">
            <div className="flex items-start gap-4">
              <Icon aria-hidden className="mt-0.5 size-6 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-semibold">
                  <Link href={`/ozellikler/${c.slug}`} className="after:absolute after:inset-0">
                    {c.name}
                  </Link>
                </h2>
                <p className="mt-1 text-pretty text-muted-foreground">{c.description}</p>
                <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  {featuresOf(c.id).map(f => (
                    <li key={f.id} id={f.slug} className="scroll-mt-24">
                      {f.title}
                    </li>
                  ))}
                </ul>
              </div>
              <ChevronRight aria-hidden className="mt-1 size-5 shrink-0 text-muted-foreground" />
            </div>
          </li>
        )
      })}
    </ul>
  )
}
