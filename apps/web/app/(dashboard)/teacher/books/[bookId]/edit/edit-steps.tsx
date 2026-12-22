import Link from 'next/link'
import { cn } from '@/lib/utils'

// KİTAP DÜZENLEME ADIMLARI. Tek uzun sayfa üç işi birden yapıyordu ve
// öğretmen "neyi neyle eşleyeceğim" sorusunun cevabını sayfanın dibindeki
// bir panelde arıyordu. Adımlar işin sırası: kitabı tanıt → içindekileri
// gir → eşle. Adres ?adim= ile taşınır (paylaşılabilir, geri tuşu çalışır).

export type EditStep = 'bilgiler' | 'icindekiler' | 'esleme'

export const EDIT_STEPS: { key: EditStep; label: string; hint: string }[] = [
  { key: 'bilgiler', label: 'Kitap bilgileri', hint: 'Ad, ders, düzey, takip türü' },
  { key: 'icindekiler', label: 'İçindekiler', hint: 'Bölümler ve sayfa aralıkları' },
  { key: 'esleme', label: 'Eşleme', hint: 'Resmî müfredat ve konularınız' },
]

export function parseEditStep(v: string | undefined): EditStep {
  return EDIT_STEPS.some(s => s.key === v) ? (v as EditStep) : 'bilgiler'
}

export function EditSteps({ bookId, active, status }: { bookId: string; active: EditStep; status: Partial<Record<EditStep, string>> }) {
  return (
    <nav aria-label="Düzenleme adımları" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {EDIT_STEPS.map((s, i) => {
        const isActive = s.key === active
        return (
          <Link
            key={s.key}
            href={`/teacher/books/${bookId}/edit?adim=${s.key}`}
            aria-current={isActive ? 'step' : undefined}
            className={cn(
              'flex items-start gap-3 rounded-xl border px-4 py-3 transition-colors',
              isActive ? 'border-primary/50 bg-primary/5 ring-1 ring-primary/20' : 'bg-card hover:bg-muted/50'
            )}
          >
            <span
              className={cn(
                'flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums',
                isActive ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
              )}
            >
              {i + 1}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium">{s.label}</span>
              <span className="block truncate text-xs text-muted-foreground">{status[s.key] ?? s.hint}</span>
            </span>
          </Link>
        )
      })}
    </nav>
  )
}
