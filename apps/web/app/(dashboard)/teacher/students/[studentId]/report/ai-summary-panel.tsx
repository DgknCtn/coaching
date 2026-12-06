'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Copy, Loader2, ShieldCheck, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { acceptAiDisclosureAction, generateStudentSummaryAction } from './ai-actions'
import type { SummaryKind } from '@/lib/ai/student-week'

// AI HAFTALIK ÖZET PANELİ (Faz 6). Yalnız AI_SUMMARIES_ENABLED açıkken
// sayfa bu paneli çizer. Hiçbir şey kaydedilmez ya da otomatik
// gönderilmez; koç metni düzenler ve kendisi iletir.

const LABEL: Record<SummaryKind, string> = {
  coach: 'Koç için haftalık özet',
  parent: 'Veli mesajı taslağı',
  plan: 'Haftalık plan taslağı',
}

export function AiSummaryPanel({ studentId, consented }: { studentId: string; consented: boolean }) {
  const [accepted, setAccepted] = useState(consented)
  const [kind, setKind] = useState<SummaryKind | null>(null)
  const [text, setText] = useState('')
  const [remaining, setRemaining] = useState<number | null>(null)
  const [pending, startTransition] = useTransition()

  function generate(k: SummaryKind) {
    setKind(k)
    startTransition(async () => {
      const res = await generateStudentSummaryAction(studentId, k)
      if ('error' in res) {
        if (res.needsConsent) setAccepted(false)
        toast.error(res.error)
        return
      }
      setText(res.text)
      setRemaining(res.remaining)
    })
  }

  function accept() {
    startTransition(async () => {
      const res = await acceptAiDisclosureAction()
      if (res.error) {
        toast.error(res.error)
        return
      }
      setAccepted(true)
    })
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      toast.success('Metin kopyalandı.')
    } catch {
      toast.error('Kopyalanamadı; metni elle seçin.')
    }
  }

  return (
    <div className="space-y-4 rounded-lg border bg-card p-4 print:hidden">
      <p className="text-sm text-muted-foreground">
        Son haftanın ödev, teslim, onay, durum bildirimi ve kitap ilerlemesi sayılarından taslak
        üretir. Yapay zekâ sağlayıcısına öğrencinin adı, mesajları ve notlarınız{' '}
        <span className="font-medium text-foreground">gönderilmez</span>; yalnız sayılar ve kitap
        adları gider. Taslağı kontrol edip düzenledikten sonra kullanın.
      </p>

      {/* AÇIK ONAY (167 · Apple 5.1.2(i)): sağlayıcı adı ve giden veri
          ilk kullanımdan önce gösterilir; onaylanmadan düğmeler kapalı. */}
      {!accepted && (
        <div className="space-y-3 rounded-md border bg-muted/40 p-3 text-sm">
          <p className="font-medium text-foreground">Üçüncü taraf yapay zekâ kullanımı</p>
          <p className="text-muted-foreground">
            Özet oluşturduğunuzda öğrencinin son haftasına ait sayılar (ödev, teslim, onay, durum
            bildirimi), sınav türü, sınıf düzeyi ve kitap adları{' '}
            <span className="font-medium text-foreground">
              Vercel AI Gateway aracılığıyla Anthropic (Claude) modeline
            </span>{' '}
            gönderilir. Öğrencinin adı, mesajları ve notlarınız gönderilmez. Üretilen metin
            kaydedilmez. Ayrıntı için{' '}
            <a href="/gizlilik" className="underline underline-offset-4">
              Gizlilik Politikası
            </a>
            .
          </p>
          <Button type="button" size="sm" disabled={pending} onClick={accept}>
            {pending ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
            Anladım, onaylıyorum
          </Button>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(['coach', 'parent', 'plan'] as const).map((k) => (
          <Button
            key={k}
            type="button"
            size="sm"
            variant={k === 'coach' ? 'default' : 'outline'}
            disabled={pending || !accepted}
            onClick={() => generate(k)}
          >
            {pending && kind === k ? <Loader2 className="animate-spin" /> : <Sparkles />}
            {LABEL[k]}
          </Button>
        ))}
      </div>

      {text && kind && (
        <div className="space-y-2">
          <Label htmlFor="ai-summary-text">{LABEL[kind]} (düzenleyebilirsiniz)</Label>
          <Textarea
            id="ai-summary-text"
            rows={kind === 'plan' ? 10 : 7}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={copy}>
              <Copy className="size-3.5" /> Kopyala
            </Button>
            {kind === 'parent' && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                render={
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(text)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                }
              >
                WhatsApp ile gönder
              </Button>
            )}
            {remaining !== null && (
              <span className="text-xs text-muted-foreground">Bu ay kalan hak: {remaining}</span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
