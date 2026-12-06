'use client'

import { useMemo, useState, useTransition } from 'react'
import { Loader2, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { MAX_MONTHS, formatKurus, quote, type PricingConfig } from '@/lib/billing/pricing'
import { pricingDraftError } from '@/lib/billing/pricing-validate'
import { savePricingAction } from './actions'

// Fiyat düzenleyici (185). Kurallar sunucuda (admin_set_pricing) da var;
// burada aynı kurallarla önceden uyarılır ve örnek tutarlar canlı
// gösterilir ki yönetici kaydetmeden etkisini görsün.

const MONTHS = Array.from({ length: MAX_MONTHS }, (_, i) => i + 1)
const SAMPLE_STUDENTS = [1, 5, 10, 20]
const SAMPLE_MONTHS = [1, 6, 12]

export function PricingEditor({ initial }: { initial: PricingConfig }) {
  const [baseTl, setBaseTl] = useState(String(initial.basePerStudentMonthKurus / 100))
  const [durations, setDurations] = useState(MONTHS.map(m => String(initial.durationDiscounts[m] ?? 0)))
  const [tiers, setTiers] = useState(
    initial.volumeDiscounts.map(t => ({ min: String(t.minStudents), percent: String(t.percent) }))
  )
  const [reason, setReason] = useState('')
  const [pending, start] = useTransition()

  const draft = useMemo(() => {
    const base = Math.round(Number(baseTl.replace(',', '.')) * 100)
    return {
      basePerStudentMonthKurus: base,
      durationDiscounts: Object.fromEntries(MONTHS.map((m, i) => [m, Number(durations[i])])),
      volumeDiscounts: tiers.map(t => ({ minStudents: Number(t.min), percent: Number(t.percent) })),
    } satisfies PricingConfig
  }, [baseTl, durations, tiers])

  const problem = pricingDraftError(draft)

  function save() {
    if (problem) return
    start(async () => {
      const res = await savePricingAction({
        baseKurus: draft.basePerStudentMonthKurus,
        durations: MONTHS.map(m => draft.durationDiscounts[m]),
        volume: draft.volumeDiscounts,
        reason,
      })
      if (res.error) toast.error(res.error)
      else {
        toast.success('Fiyatlar güncellendi. Vitrin ve ödeme ekranları yeni fiyatı gösteriyor.')
        setReason('')
      }
    })
  }

  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-lg border bg-card p-5">
        <h2 className="text-sm font-semibold">Taban fiyat</h2>
        <div className="flex max-w-xs items-center gap-2">
          <Input
            id="base"
            inputMode="decimal"
            aria-label="Öğrenci başına aylık taban fiyat (₺, KDV dahil)"
            value={baseTl}
            onChange={e => setBaseTl(e.target.value)}
          />
          <span className="shrink-0 text-sm text-muted-foreground">₺ / öğrenci / ay, KDV dahil</span>
        </div>
      </section>

      <section className="space-y-3 rounded-lg border bg-card p-5">
        <h2 className="text-sm font-semibold">Süre indirimi (%)</h2>
        <p className="text-xs text-muted-foreground">Uzun süre kısa süreden pahalıya gelemez: değerler azalmamalı.</p>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {MONTHS.map((m, i) => (
            <div key={m} className="space-y-1">
              <Label htmlFor={`d-${m}`} className="text-xs">
                {m} ay
              </Label>
              <Input
                id={`d-${m}`}
                inputMode="numeric"
                value={durations[i]}
                onChange={e => setDurations(d => d.map((v, j) => (j === i ? e.target.value : v)))}
              />
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3 rounded-lg border bg-card p-5">
        <h2 className="text-sm font-semibold">Adet indirimi kademeleri</h2>
        <p className="text-xs text-muted-foreground">
          İlk kademe 1 öğrenciden başlar; eşikler artan, yüzdeler azalmayan olmalı.
        </p>
        <div className="space-y-2">
          {tiers.map((t, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <Input
                aria-label={`${i + 1}. kademe en az öğrenci`}
                inputMode="numeric"
                className="w-24"
                value={t.min}
                disabled={i === 0}
                onChange={e => setTiers(ts => ts.map((x, j) => (j === i ? { ...x, min: e.target.value } : x)))}
              />
              <span className="text-sm text-muted-foreground">öğrenci ve üzeri →</span>
              <Input
                aria-label={`${i + 1}. kademe indirim yüzdesi`}
                inputMode="numeric"
                className="w-20"
                value={t.percent}
                onChange={e => setTiers(ts => ts.map((x, j) => (j === i ? { ...x, percent: e.target.value } : x)))}
              />
              <span className="text-sm text-muted-foreground">%</span>
              {i > 0 && (
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`${i + 1}. kademeyi sil`}
                  onClick={() => setTiers(ts => ts.filter((_, j) => j !== i))}
                >
                  <Trash2 />
                </Button>
              )}
            </div>
          ))}
        </div>
        {tiers.length < 12 && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              setTiers(ts => [...ts, { min: String(Number(ts[ts.length - 1]?.min ?? 0) * 2 || 2), percent: ts[ts.length - 1]?.percent ?? '0' }])
            }
          >
            <Plus />
            Kademe ekle
          </Button>
        )}
      </section>

      <section className="space-y-3 rounded-lg border bg-card p-5">
        <h2 className="text-sm font-semibold">Önizleme (KDV dahil toplam)</h2>
        {problem ? (
          <p className="text-sm text-destructive-foreground">{problem}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-1 pr-4 font-medium">Öğrenci</th>
                  {SAMPLE_MONTHS.map(m => (
                    <th key={m} className="py-1 pr-4 font-medium">
                      {m} ay
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SAMPLE_STUDENTS.map(n => (
                  <tr key={n} className="border-t">
                    <td className="py-1.5 pr-4">{n}</td>
                    {SAMPLE_MONTHS.map(m => {
                      const now = quote(n, m, draft)
                      const before = quote(n, m, initial)
                      return (
                        <td key={m} className="py-1.5 pr-4">
                          {formatKurus(now.grossKurus)}
                          {now.grossKurus !== before.grossKurus && (
                            <span className="ml-1 text-xs text-muted-foreground">(şu an {formatKurus(before.grossKurus)})</span>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-lg border bg-card p-5">
        <Label htmlFor="reason">Gerekçe (yönetim kaydına yazılır, en az 10 karakter)</Label>
        <Textarea id="reason" rows={2} value={reason} onChange={e => setReason(e.target.value)} />
        <Button type="button" disabled={pending || !!problem || reason.trim().length < 10} onClick={save}>
          {pending && <Loader2 className="animate-spin" />}
          Fiyatları kaydet
        </Button>
      </section>
    </div>
  )
}
