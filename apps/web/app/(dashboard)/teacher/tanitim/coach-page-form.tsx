'use client'

import { useState, useTransition } from 'react'
import { Copy, ExternalLink, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { CoachProfile } from '@/components/coach/coach-profile'
import { Section } from '@/components/shared/section'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { CoachPage, CoachPageInput } from '@/lib/coach-page'
import { saveCoachPageAction } from './actions'

const splitTags = (s: string) => [...new Set(s.split(',').map(t => t.trim()).filter(Boolean))]

export function CoachPageForm({ page, baseUrl }: { page: CoachPage; baseUrl: string }) {
  const [v, setV] = useState<CoachPageInput>({ ...page, tags: page.tags.join(', ') })
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const set = (patch: Partial<CoachPageInput>) => setV(old => ({ ...old, ...patch }))
  const url = `${baseUrl}${page.slug}`

  function save(published: boolean) {
    setError(null)
    startTransition(async () => {
      const res = await saveCoachPageAction({ ...v, published })
      if (res.error) return setError(res.error)
      set({ published, slug: res.slug ?? v.slug })
      toast.success(published ? 'Sayfanız yayında.' : page.published ? 'Sayfanız yayından kaldırıldı.' : 'Taslak kaydedildi.')
    })
  }

  return (
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2">
      <Section title="Sayfanız" variant="card" contentClassName="p-5">
        {page.published && (
          <div className="mb-5 space-y-2 rounded-lg border border-success-border bg-success-subtle p-3">
            <p className="text-sm font-medium">Yayında</p>
            <p className="text-sm break-all">{url}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => navigator.clipboard.writeText(url).then(() => toast.success('Bağlantı kopyalandı.'), () => toast.error('Kopyalanamadı. Bağlantıyı elle seçin.'))}
              >
                <Copy />
                Bağlantıyı kopyala
              </Button>
              <Button size="sm" variant="ghost" nativeButton={false} render={<a href={`/koc/${page.slug}`} target="_blank" rel="noopener noreferrer" />}>
                <ExternalLink />
                Sayfayı aç
              </Button>
            </div>
          </div>
        )}
        <form
          className="space-y-4"
          onSubmit={e => {
            e.preventDefault()
            save(true)
          }}
        >
          <Field id="cp-name" label="Görünen ad">
            <Input id="cp-name" required maxLength={80} value={v.displayName} onChange={e => set({ displayName: e.target.value })} />
          </Field>
          <Field id="cp-headline" label="Kısa cümle">
            <Input id="cp-headline" maxLength={120} placeholder="YKS matematik koçu" value={v.headline} onChange={e => set({ headline: e.target.value })} />
          </Field>
          <Field id="cp-about" label="Kendinizi anlatın" help="Nasıl çalıştığınızı ve kimlerle çalıştığınızı yazın. Öğrenci adı paylaşmayın.">
            <Textarea id="cp-about" rows={7} maxLength={1500} aria-describedby="cp-about-help" value={v.about} onChange={e => set({ about: e.target.value })} />
          </Field>
          <Field id="cp-tags" label="Çalışma alanları" help="Virgülle ayırın.">
            <Input id="cp-tags" placeholder="TYT, AYT, LGS" aria-describedby="cp-tags-help" value={v.tags} onChange={e => set({ tags: e.target.value })} />
          </Field>
          <Field id="cp-city" label="Şehir (isteğe bağlı)">
            <Input id="cp-city" maxLength={60} value={v.city} onChange={e => set({ city: e.target.value })} />
          </Field>
          <label className="flex items-center gap-2.5 text-sm">
            <input type="checkbox" className="size-4 accent-primary" checked={v.online} onChange={e => set({ online: e.target.checked })} />
            Çevrim içi görüşüyorum
          </label>
          <Field id="cp-slug" label="Sayfa adresi" help={page.published ? 'Değiştirirseniz daha önce paylaştığınız bağlantı çalışmaz.' : 'Boş bırakırsanız adınızdan oluşturulur.'}>
            <div className="flex items-center gap-1.5">
              <span className="text-sm text-muted-foreground">/koc/</span>
              <Input id="cp-slug" maxLength={60} autoCapitalize="none" spellCheck={false} aria-describedby="cp-slug-help" value={v.slug} onChange={e => set({ slug: e.target.value })} />
            </div>
          </Field>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              {page.published ? 'Değişiklikleri yayınla' : 'Yayınla'}
            </Button>
            <Button type="button" variant="outline" disabled={pending} onClick={() => save(false)}>
              {page.published ? 'Yayından kaldır' : 'Taslak olarak kaydet'}
            </Button>
          </div>
        </form>
      </Section>
      <Section title="Önizleme" variant="card" contentClassName="p-6">
        <CoachProfile preview page={{ ...v, tags: splitTags(v.tags) }} />
      </Section>
    </div>
  )
}

function Field({ id, label, help, children }: { id: string; label: string; help?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {help && (
        <p id={`${id}-help`} className="text-xs text-muted-foreground">
          {help}
        </p>
      )}
    </div>
  )
}
