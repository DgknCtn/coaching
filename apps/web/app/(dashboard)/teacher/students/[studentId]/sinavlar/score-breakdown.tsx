import { Badge } from '@/components/ui/badge'
import type { QuestionGroup } from '@iz/shared/exam-paste'

// PUANIN DÖKÜMÜ (Revize 3.0 · Ekran 3): 100 puanlık şerit, öğrenme
// çıktısı ya da konu başına bir blok; blok genişliği o grubun puan
// ağırlığı, dolu kısım alınan puan. Altında grup başına tek satır ve OYSS
// önerisi bir kez (EBA etiketiyle, öğretmen yorumundan ayrı).

const fmt = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })

export function ScoreBreakdown({ groups, topicName }: { groups: QuestionGroup[]; topicName: Map<string, string> }) {
  const label = (g: QuestionGroup) => (g.topicId ? topicName.get(g.topicId) : null) ?? g.outcomeText ?? 'Soru'
  const unlinked = groups.some(g => !g.topicId)
  return (
    <div className="space-y-4">
      <div
        className="grid gap-x-1"
        style={{ gridTemplateColumns: groups.map(g => `minmax(0, ${g.max}fr)`).join(' ') }}
        role="img"
        aria-label={`Puan dökümü: ${groups.map(g => `${g.range}. soru ${g.got ?? '?'} / ${g.max}`).join(', ')}`}
      >
        {groups.map(g => (
          <div key={`${g.key}-${g.range}`} className="min-w-0 space-y-1.5">
            <div className="h-7 overflow-hidden rounded-sm border bg-muted">
              <div className="h-full bg-primary/80" style={{ width: `${g.got === null ? 0 : (g.got / g.max) * 100}%` }} />
            </div>
            <p className="truncate text-[11px] leading-4 text-muted-foreground" title={label(g)}>
              <span className="font-medium text-foreground tabular-nums">{g.range}</span> · {label(g)}
            </p>
            <p className="text-xs font-medium tabular-nums leading-4">
              {g.got === null ? '?' : fmt(g.got)} / {fmt(g.max)}
            </p>
          </div>
        ))}
      </div>

      <ul className="divide-y rounded-md border text-sm">
        {groups.map(g => (
          <li key={`${g.key}-${g.range}-row`} className="grid grid-cols-[56px_minmax(0,1fr)_72px] gap-x-3 px-3 py-2.5">
            <span className="text-xs tabular-nums text-muted-foreground">{g.questionNos.length > 1 ? `${g.range}. sorular` : `${g.range}. soru`}</span>
            <div className="min-w-0 space-y-1">
              <p className="leading-5">{g.outcomeText ?? '—'}</p>
              <p className="text-xs text-muted-foreground">
                Konu: {g.topicId ? (topicName.get(g.topicId) ?? 'Konu') : <span className="text-warning-foreground">bağlanmadı</span>}
              </p>
              {g.recommendationText && (
                <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                  <Badge variant="outline" className="shrink-0">
                    EBA
                  </Badge>
                  <span className="leading-5">{g.recommendationText}</span>
                </p>
              )}
            </div>
            <span className="text-right tabular-nums">
              {g.got === null ? '?' : fmt(g.got)} / {fmt(g.max)}
            </span>
          </li>
        ))}
      </ul>
      {unlinked && (
        <p className="text-xs text-muted-foreground">
          Bazı sorular bir müfredat konusuna bağlı değil; konu tablosundaki &quot;Sınav&quot; sütunu için &quot;Sonucu düzenle&quot;den konuları seçin.
        </p>
      )}
    </div>
  )
}
