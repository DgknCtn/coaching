'use client'

import { useState, useTransition } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { yearlySavingPercent, type LicensePackage } from '@iz/shared/license-packages'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { formatKurus } from '@/lib/billing/pricing'
import { packagesDraftError } from '@/lib/billing/packages-validate'
import { formatPercent } from '@/lib/format'
import { savePackagesAction } from './actions'

const toKurus = (v: string) => Math.round(Number(v.trim().replace(',', '.')) * 100)
const toTl = (kurus: number) => String(kurus / 100).replace('.', ',')

// PAKET FİYATLARI (204): tek yerden, web + App Store + Google Play.
export function PackagesEditor({ initial, stores }: { initial: LicensePackage[]; stores: string[] }) {
  const [rows, setRows] = useState(
    initial.map(p => ({ studentLimit: p.studentLimit, monthly: toTl(p.monthlyKurus), yearly: toTl(p.yearlyKurus) }))
  )
  const [reason, setReason] = useState('')
  const [pending, start] = useTransition()

  const draft = rows.map(r => ({ studentLimit: r.studentLimit, monthlyKurus: toKurus(r.monthly), yearlyKurus: toKurus(r.yearly) }))
  const problem = packagesDraftError(draft)
  const changed = draft.some((d, i) => d.monthlyKurus !== initial[i].monthlyKurus || d.yearlyKurus !== initial[i].yearlyKurus)

  const edit = (i: number, key: 'monthly' | 'yearly', value: string) =>
    setRows(rs => rs.map((r, j) => (j === i ? { ...r, [key]: value } : r)))

  function save() {
    start(async () => {
      const res = await savePackagesAction({ packages: draft, reason })
      if (res.error) toast.error(res.error, { duration: 12_000 })
      else {
        toast.success(stores.length ? `Fiyatlar web, ${stores.join(' ve ')} için güncellendi.` : 'Web fiyatları güncellendi.')
        setReason('')
      }
    })
  }

  return (
    <div className="space-y-6">
      <section className="rounded-lg border bg-card p-5">
        <h2 className="text-sm font-semibold">Mağaza bağlantısı</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {['App Store', 'Google Play'].map(name => (
            <li key={name} className="flex justify-between gap-4 sm:max-w-sm">
              <span>{name}</span>
              <span className={stores.includes(name) ? 'text-success-foreground' : 'text-muted-foreground'}>
                {stores.includes(name) ? 'Bağlı, fiyat birlikte değişir' : 'Bağlı değil'}
              </span>
            </li>
          ))}
        </ul>
        {stores.length < 2 && (
          <p className="mt-2 text-xs text-muted-foreground">
            Bağlı olmayan mağazaya fiyat gitmez. Uygulama orada satıştaysa fiyatı o mağazanın panelinden de değiştirin.
          </p>
        )}
      </section>

      <section className="rounded-lg border bg-card p-5">
        <h2 className="text-sm font-semibold">Paketler (₺, KDV dahil)</h2>
        <div className="mt-4 divide-y">
          {rows.map((r, i) => {
            const d = draft[i]
            const before = initial[i]
            const valid = Number.isInteger(d.monthlyKurus) && Number.isInteger(d.yearlyKurus) && d.monthlyKurus > 0
            return (
              <div key={r.studentLimit} className="grid grid-cols-2 gap-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-[8rem_1fr_1fr_12rem] sm:items-end">
                <p className="col-span-2 text-sm font-medium sm:col-span-1 sm:pb-2">{r.studentLimit} öğrenci</p>
                <div className="space-y-1">
                  <Label htmlFor={`m-${r.studentLimit}`} className="text-xs">
                    Aylık
                  </Label>
                  <Input id={`m-${r.studentLimit}`} inputMode="decimal" value={r.monthly} onChange={e => edit(i, 'monthly', e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`y-${r.studentLimit}`} className="text-xs">
                    Yıllık
                  </Label>
                  <Input id={`y-${r.studentLimit}`} inputMode="decimal" value={r.yearly} onChange={e => edit(i, 'yearly', e.target.value)} />
                </div>
                <p className="col-span-2 text-xs text-muted-foreground tabular-nums sm:col-span-1 sm:pb-2">
                  {valid && `Yıllıkta ${formatPercent(yearlySavingPercent(d))} indirim`}
                  {(d.monthlyKurus !== before.monthlyKurus || d.yearlyKurus !== before.yearlyKurus) && (
                    <span className="block">
                      Şu an {formatKurus(before.monthlyKurus)} / {formatKurus(before.yearlyKurus)}
                    </span>
                  )}
                </p>
              </div>
            )
          })}
        </div>
        {problem && <p className="mt-3 text-sm text-destructive-foreground">{problem}</p>}
        <p className="mt-3 text-xs text-muted-foreground">
          Mağazadaki mevcut aboneler eski fiyattan yenilenir. Apple yalnız kendi listesindeki tutarları kabul eder; uymayan tutarda
          en yakın iki fiyat söylenir.
        </p>
      </section>

      <section className="space-y-3 rounded-lg border bg-card p-5">
        <Label htmlFor="reason">Gerekçe (yönetim kaydına yazılır, en az 10 karakter)</Label>
        <Textarea id="reason" rows={2} value={reason} onChange={e => setReason(e.target.value)} />
        <Button type="button" disabled={pending || !!problem || !changed || reason.trim().length < 10} onClick={save}>
          {pending && <Loader2 className="animate-spin" />}
          Fiyatları kaydet
        </Button>
      </section>
    </div>
  )
}
