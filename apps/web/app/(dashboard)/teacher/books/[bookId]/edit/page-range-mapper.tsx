'use client'

import { useMemo, useState, useTransition } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import type { CurriculumTheme } from '@iz/shared/curriculum-catalog'
import { buildPageMapping } from '@iz/shared/curriculum-coverage'
import { formatRanges, parseRanges, unionRanges, type PageRange } from '@iz/shared/page-ranges'
import { setBookPageCurriculumAction } from '../actions'

// SAYFA ARALIĞIYLA EŞLEME (190) — Müfredat Mantığı'ndaki kitap girişi:
//   1. Tema kapsamı: bu kitapta temaya giren sayfalar (Parkur sf. 2-97).
//   2. Çıktı kapsamı: hangi aralık hangi öğrenme çıktısına (sf. 22-27 →
//      MAT.10.1.4). Bölüm adı değil içerik belirler.
//   Kalan sayfalar kendiliğinden "tema geneli" olur; açıkta sayfa kalmaz.
// Bölüm yapısı değişmez; sayfa aralığı bağı bölüm bağından önce gelir.

export interface SavedRange {
  themeId: string
  outcomeId: string | null
  start: number
  end: number
}

const fmt = (rs: PageRange[]) => (rs.length ? formatRanges(rs) : '')

function prefill(theme: CurriculumTheme | undefined, saved: SavedRange[]) {
  const mine = saved.filter(r => r.themeId === theme?.id)
  return {
    scope: fmt(unionRanges(mine.map(r => ({ start: r.start, end: r.end })))),
    outcomes: Object.fromEntries(
      (theme?.outcomes ?? []).map(o => [o.id, fmt(mine.filter(r => r.outcomeId === o.id).map(r => ({ start: r.start, end: r.end })))])
    ) as Record<string, string>,
  }
}

export function PageRangeMapper({
  bookId,
  themes,
  saved,
  pageBounds,
}: {
  bookId: string
  themes: CurriculumTheme[]
  saved: SavedRange[]
  /** Kitabın ilk ve son sayfası (ipucu). */
  pageBounds: { first: number; last: number } | null
}) {
  const firstWithData = themes.find(t => saved.some(r => r.themeId === t.id)) ?? themes[0]
  const [themeId, setThemeId] = useState(firstWithData?.id ?? '')
  const theme = themes.find(t => t.id === themeId)
  const [scope, setScope] = useState(() => prefill(theme, saved).scope)
  const [outcomes, setOutcomes] = useState<Record<string, string>>(() => prefill(theme, saved).outcomes)
  const [pending, start] = useTransition()

  function pickTheme(id: string) {
    setThemeId(id)
    const p = prefill(
      themes.find(t => t.id === id),
      saved
    )
    setScope(p.scope)
    setOutcomes(p.outcomes)
  }

  const result = useMemo(() => {
    const sc = parseRanges(scope)
    if (sc.invalid.length) return { error: `Okunamadı: ${sc.invalid.join(', ')}` }
    const parsed: { outcomeId: string; ranges: PageRange[] }[] = []
    for (const o of theme?.outcomes ?? []) {
      const p = parseRanges(outcomes[o.id] ?? '')
      if (p.invalid.length) return { error: `${o.code}: okunamadı (${p.invalid.join(', ')})` }
      parsed.push({ outcomeId: o.id, ranges: p.ranges })
    }
    return buildPageMapping(sc.ranges, parsed)
  }, [scope, outcomes, theme])

  const general = 'rows' in result ? fmt(result.rows.filter(r => r.outcomeId === null).map(r => ({ start: r.start, end: r.end }))) : ''
  const hasSaved = saved.some(r => r.themeId === themeId)

  function save(rows: { start: number; end: number; outcomeId: string | null }[]) {
    start(async () => {
      const r = await setBookPageCurriculumAction(bookId, themeId, rows)
      if (r.error) toast.error(r.error)
      else toast.success(rows.length ? 'Sayfa aralıkları kaydedildi.' : 'Bu temanın sayfa aralıkları kaldırıldı.')
    })
  }

  if (!theme) return null

  return (
    <div className="space-y-4 rounded-md border p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Sayfa aralığıyla eşle</p>
          <p className="text-xs text-muted-foreground">
            Bölüm adına değil içeriğe bakın. Bölüm yapısı değişmez; sayfa aralığı bağı bölüm bağından önce gelir.
            {pageBounds ? ` Kitap: sf. ${pageBounds.first}–${pageBounds.last}.` : ''}
          </p>
        </div>
        <div className="w-64">
          <NativeSelect aria-label="Tema" value={themeId} onChange={e => pickTheme(e.target.value)}>
            {themes.map(t => (
              <option key={t.id} value={t.id}>
                {t.ord}. Tema: {t.name}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="pr-scope">1. Tema kapsamı · bu kitapta temaya giren sayfalar</Label>
        <div className="flex gap-2">
          <Input id="pr-scope" value={scope} onChange={e => setScope(e.target.value)} placeholder="ör. 2-97" />
          {pageBounds && (
            <Button type="button" variant="outline" size="sm" className="h-9 shrink-0" onClick={() => setScope(`${pageBounds.first}-${pageBounds.last}`)}>
              Tüm kitap (sf. {pageBounds.first}–{pageBounds.last})
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">2. Çıktı kapsamı · hangi aralık hangi öğrenme çıktısına hizmet ediyor</p>
        {theme.outcomes.map(o => (
          <div key={o.id} className="grid grid-cols-1 gap-1.5 sm:grid-cols-[minmax(0,1fr)_200px] sm:items-center">
            <Label htmlFor={`pr-${o.id}`} className="text-sm font-normal">
              <span className="font-mono text-xs text-primary">{o.code}</span> {o.text ?? <span className="text-muted-foreground">Metin bekleniyor</span>}
            </Label>
            <Input id={`pr-${o.id}`} value={outcomes[o.id] ?? ''} onChange={e => setOutcomes(prev => ({ ...prev, [o.id]: e.target.value }))} placeholder="ör. 22-27" />
          </div>
        ))}
      </div>

      <div className="rounded-md bg-muted/50 px-3 py-2 text-sm">
        {!scope.trim() ? (
          // Henüz bir şey yazılmadı: hata değil, nereden başlanacağı.
          <span className="text-muted-foreground">Önce 1. adımda bu temanın kitaptaki sayfalarını yazın; sonra çıktıların aralıklarını.</span>
        ) : 'error' in result ? (
          <span className="text-destructive-foreground">{result.error}</span>
        ) : (
          <>
            Kalan sayfalar <b>tema geneline</b> bağlanır (karma test, tekrar): {general ? `sf. ${general}` : 'kalan sayfa yok'}.
          </>
        )}
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        {hasSaved && (
          <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => save([])}>
            Bu temanın aralıklarını kaldır
          </Button>
        )}
        <Button type="button" size="sm" disabled={pending || 'error' in result} onClick={() => 'rows' in result && save(result.rows)}>
          {pending && <Loader2 className="animate-spin" />}
          Aralıkları kaydet
        </Button>
      </div>
    </div>
  )
}
