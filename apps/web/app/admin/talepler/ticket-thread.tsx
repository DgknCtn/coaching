'use client'

import { useCallback, useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { adminCloseTicketAction, adminLoadMessagesAction, adminReplyAction, type AdminMessage } from './actions'

// SEÇİLİ TALEBİN YAZIŞMASI. Yalnız açılan talebin mesajları yüklenir.

interface TicketThreadProps {
  ticketId: string
  subject: string
  workspaceName: string
  openedBy: string | null
  category: string
  statusLabel: string
  statusVariant: 'info' | 'success' | 'neutral'
  closed: boolean
}

export function TicketThread(props: TicketThreadProps) {
  const [messages, setMessages] = useState<AdminMessage[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [body, setBody] = useState('')
  const [pending, startTransition] = useTransition()

  const load = useCallback(() => {
    setFailed(false)
    startTransition(async () => {
      const res = await adminLoadMessagesAction(props.ticketId)
      if (res.error) setFailed(true)
      else setMessages(res.messages ?? [])
    })
  }, [props.ticketId])

  useEffect(load, [load])

  function reply() {
    startTransition(async () => {
      const res = await adminReplyAction(props.ticketId, body)
      if (res.error) {
        toast.error(res.error)
        return
      }
      setBody('')
      const fresh = await adminLoadMessagesAction(props.ticketId)
      if (!fresh.error) setMessages(fresh.messages ?? [])
      toast.success('Yanıt gönderildi.')
    })
  }

  function close() {
    startTransition(async () => {
      const res = await adminCloseTicketAction(props.ticketId)
      if (res.error) toast.error(res.error)
      else toast.success('Talep kapatıldı.')
    })
  }

  return (
    <article className="flex flex-col rounded-lg border bg-card">
      <header className="border-b p-4">
        <Link href="/admin/talepler" className="mb-2 inline-flex min-h-9 items-center gap-1.5 text-sm font-medium lg:hidden">
          <ArrowLeft className="size-4" aria-hidden /> Bütün talepler
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="min-w-0 text-base font-semibold break-words">{props.subject}</h2>
          <Badge variant={props.statusVariant}>{props.statusLabel}</Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          <Link href={`/admin/ara?q=${encodeURIComponent(props.workspaceName)}`} className="font-medium text-foreground underline underline-offset-4">
            {props.workspaceName}
          </Link>
          {props.openedBy && ` · ${props.openedBy}`} · {props.category}
        </p>
      </header>

      <div className="space-y-3 p-4" aria-live="polite">
        {failed ? (
          <p role="alert" className="text-sm">
            Yazışma alınamadı.{' '}
            <button type="button" onClick={load} className="font-medium underline underline-offset-4">
              Yeniden dene
            </button>
          </p>
        ) : messages === null ? (
          <p className="text-sm text-muted-foreground">Yükleniyor…</p>
        ) : (
          messages.map((m, i) => (
            <div key={i} className={cn('max-w-[42rem] rounded-lg border p-3 sm:w-fit sm:max-w-[85%]', m.is_staff ? 'ml-auto border-primary/30 bg-primary/5' : 'bg-muted/50')}>
              <p className="flex flex-wrap items-baseline justify-between gap-x-4 text-xs">
                <span className="font-medium">{m.is_staff ? `${m.author_name ?? 'Destek'} (ekip)` : (m.author_name ?? 'Bilinmiyor')}</span>
                <time className="text-muted-foreground tabular-nums">
                  {new Date(m.created_at).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                </time>
              </p>
              <p className="mt-1.5 text-sm leading-relaxed break-words whitespace-pre-wrap">{m.body}</p>
            </div>
          ))
        )}
      </div>

      <div className="space-y-2 border-t p-4">
        <Textarea
          rows={4}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={5000}
          placeholder={props.closed ? 'Yanıtlarsanız talep yeniden açılır…' : 'Yanıtınızı yazın…'}
          aria-label={`${props.subject} yanıtı`}
        />
        <div className="flex flex-wrap justify-between gap-2">
          <Button type="button" onClick={reply} disabled={pending || body.trim() === ''}>
            {pending && body.trim() !== '' ? 'Gönderiliyor…' : 'Yanıtla'}
          </Button>
          {!props.closed && (
            <Button type="button" variant="outline" onClick={close} disabled={pending}>
              Talebi kapat
            </Button>
          )}
        </div>
      </div>
    </article>
  )
}
