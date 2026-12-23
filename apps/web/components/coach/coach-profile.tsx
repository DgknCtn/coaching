import { MapPin, Video } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { PublicCoachPage } from '@/lib/coach-page'

/** Koç sayfasının tanıtım bölümü: /koc/<adres> ve düzenleyicideki önizleme aynı bileşen. */
export function CoachProfile({ page, preview = false }: { page: PublicCoachPage; preview?: boolean }) {
  const Name = preview ? 'p' : 'h1'
  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <Name className="font-heading text-3xl font-bold tracking-tight text-balance break-words">{page.displayName || 'Adınız'}</Name>
        {page.headline && <p className="text-lg text-muted-foreground text-pretty break-words">{page.headline}</p>}
      </header>
      {(page.city || page.online) && (
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {page.city && (
            <li className="flex items-center gap-1.5">
              <MapPin className="size-4 text-muted-foreground" aria-hidden />
              {page.city}
            </li>
          )}
          {page.online && (
            <li className="flex items-center gap-1.5">
              <Video className="size-4 text-muted-foreground" aria-hidden />
              Çevrim içi görüşme
            </li>
          )}
        </ul>
      )}
      {page.tags.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Çalışma alanları">
          {page.tags.map(t => (
            <li key={t}>
              <Badge variant="secondary">{t}</Badge>
            </li>
          ))}
        </ul>
      )}
      {page.about && <p className="max-w-prose whitespace-pre-line leading-relaxed break-words">{page.about}</p>}
    </div>
  )
}
