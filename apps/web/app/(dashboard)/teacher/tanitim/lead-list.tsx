'use client'

import { useTransition } from 'react'
import { MessageCircle, Phone, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { waLink } from '@iz/shared/wa-link'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatDateTr } from '@/lib/format'
import type { CoachLead } from '@/lib/coach-page'
import { deleteLeadAction, setLeadStatusAction } from './actions'

export function LeadList({ leads }: { leads: CoachLead[] }) {
  if (leads.length === 0) return <p className="px-4 py-6 text-sm text-muted-foreground">Henüz istek yok. Sayfanızın bağlantısını paylaşınca gelen istekler burada görünür.</p>
  return (
    <ul className="divide-y">
      {leads.map(l => (
        <Lead key={l.id} lead={l} />
      ))}
    </ul>
  )
}

function Lead({ lead }: { lead: CoachLead }) {
  const [pending, startTransition] = useTransition()
  const run = (work: () => Promise<{ error?: string }>, done: string) =>
    startTransition(async () => {
      const res = await work()
      if (res.error) toast.error(res.error)
      else toast.success(done)
    })
  const chat = waLink(lead.phone)
  const waiting = lead.status === 'new'
  return (
    <li className="flex flex-col gap-3 p-4 md:flex-row md:items-start md:justify-between">
      <div className="min-w-0 space-y-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
          {lead.name}
          {waiting && <Badge>Yeni</Badge>}
        </p>
        <p className="text-sm text-muted-foreground">
          {[lead.applicant === 'parent' ? 'Veli' : 'Öğrenci', lead.grade, formatDateTr(lead.created_at)].filter(Boolean).join(' · ')}
        </p>
        {lead.note && <p className="max-w-prose text-sm whitespace-pre-line break-words">{lead.note}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" nativeButton={false} render={<a href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`} />}>
          <Phone />
          {lead.phone}
        </Button>
        {chat && (
          <Button size="sm" variant="outline" nativeButton={false} render={<a href={chat} target="_blank" rel="noopener noreferrer" />}>
            <MessageCircle />
            WhatsApp
          </Button>
        )}
        {waiting && (
          <Button size="sm" disabled={pending} onClick={() => run(() => setLeadStatusAction(lead.id, 'contacted'), 'Görüşüldü olarak işaretlendi.')}>
            Görüştüm
          </Button>
        )}
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={`${lead.name} isteğini sil`}
          disabled={pending}
          onClick={() => {
            if (window.confirm(`${lead.name} adlı kişinin isteği silinsin mi? Bu işlem geri alınamaz.`)) run(() => deleteLeadAction(lead.id), 'İstek silindi.')
          }}
        >
          <Trash2 />
        </Button>
      </div>
    </li>
  )
}
