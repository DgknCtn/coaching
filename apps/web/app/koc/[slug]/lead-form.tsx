'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { CheckCircle2, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { LeadInput } from '@/lib/coach-page'
import { requestIntroAction } from './actions'

const EMPTY: LeadInput = { name: '', phone: '', applicant: 'parent', grade: '', note: '', consent: false, website: '' }

export function LeadForm({ slug, coachName }: { slug: string; coachName: string }) {
  const [v, setV] = useState(EMPTY)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [pending, startTransition] = useTransition()
  const set = (patch: Partial<LeadInput>) => setV(old => ({ ...old, ...patch }))

  if (sent) {
    return (
      <div role="status" className="mt-5 flex gap-3 rounded-lg border border-success-border bg-success-subtle p-4">
        <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden />
        <p className="text-sm">
          <strong className="block">İsteğiniz iletildi.</strong>
          {coachName} yazdığınız numaradan size ulaşacak.
        </p>
      </div>
    )
  }

  return (
    <form
      className="mt-5 space-y-4"
      onSubmit={e => {
        e.preventDefault()
        setError(null)
        startTransition(async () => {
          const res = await requestIntroAction(slug, v).catch(() => ({ success: false, error: 'Bağlantı kurulamadı. Yeniden deneyin.' }))
          if (res.success) setSent(true)
          else setError(res.error ?? 'İsteğiniz iletilemedi. Yeniden deneyin.')
        })
      }}
    >
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Siz kimsiniz?</legend>
        <div className="grid grid-cols-2 gap-2">
          {([['parent', 'Veliyim'], ['student', 'Öğrenciyim']] as const).map(([value, label]) => (
            <label key={value} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm has-checked:border-primary has-checked:bg-primary/5">
              <input type="radio" name="applicant" className="accent-primary" checked={v.applicant === value} onChange={() => set({ applicant: value })} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="space-y-2">
        <Label htmlFor="lead-name">Adınız soyadınız</Label>
        <Input id="lead-name" autoComplete="name" required maxLength={80} value={v.name} onChange={e => set({ name: e.target.value })} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="lead-phone">Telefonunuz</Label>
        <Input id="lead-phone" type="tel" autoComplete="tel" placeholder="05xx xxx xx xx" required maxLength={20} value={v.phone} onChange={e => set({ phone: e.target.value })} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="lead-grade">Sınıf ya da sınav (isteğe bağlı)</Label>
        <Input id="lead-grade" placeholder="11. sınıf, YKS" maxLength={40} value={v.grade} onChange={e => set({ grade: e.target.value })} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="lead-note">Notunuz (isteğe bağlı)</Label>
        <Textarea id="lead-note" rows={3} maxLength={500} value={v.note} onChange={e => set({ note: e.target.value })} />
      </div>
      <div className="hidden" aria-hidden>
        <input tabIndex={-1} autoComplete="off" name="website" value={v.website} onChange={e => set({ website: e.target.value })} />
      </div>
      <label className="flex items-start gap-2.5 text-sm">
        <input type="checkbox" required className="mt-0.5 size-4 shrink-0 accent-primary" checked={v.consent} onChange={e => set({ consent: e.target.checked })} />
        <span>
          18 yaşından büyüğüm. Bilgilerimin beni araması için {coachName} ile paylaşılmasını kabul ediyorum.{' '}
          <Link href="/gizlilik" target="_blank" className="underline underline-offset-2">
            Gizlilik metni
          </Link>
        </span>
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Ön görüşme iste
      </Button>
    </form>
  )
}
