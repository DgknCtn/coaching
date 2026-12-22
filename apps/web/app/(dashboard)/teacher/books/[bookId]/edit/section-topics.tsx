'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { TopicMultiSelect, type TopicOption } from '@/components/shared/topic-multi-select'
import { setSectionTopicsAction } from '../actions'

// BÖLÜM → KONULARINIZ. Kendi konu listeniz (Müfredat › Akademik Akış);
// resmî müfredattan ayrı ve ondan önce de vardı. Bölüm düzenleme
// satırının içindeydi; öğretmen bunu resmî müfredat bağıyla karıştırıyordu.
// Artık Eşleme adımında, kendi başlığı altında.

export interface TopicSection {
  id: string
  title: string
  pages: string
  topicIds: string[]
}

export function SectionTopics({
  bookId,
  sections,
  topics,
  topicsFiltered,
}: {
  bookId: string
  sections: TopicSection[]
  topics: TopicOption[]
  topicsFiltered: boolean
}) {
  if (sections.length === 0) return <p className="text-sm text-muted-foreground">Önce İçindekiler adımında bölüm ekleyin.</p>
  return (
    <ul className="divide-y rounded-lg border">
      {sections.map(s => (
        <Row key={s.id} bookId={bookId} section={s} topics={topics} topicsFiltered={topicsFiltered} />
      ))}
    </ul>
  )
}

function Row({ bookId, section, topics, topicsFiltered }: { bookId: string; section: TopicSection; topics: TopicOption[]; topicsFiltered: boolean }) {
  const router = useRouter()
  const [ids, setIds] = useState(section.topicIds)
  const [pending, start] = useTransition()
  const dirty = ids.length !== section.topicIds.length || ids.some(id => !section.topicIds.includes(id))

  function save() {
    start(async () => {
      const r = await setSectionTopicsAction(bookId, section.id, ids)
      if (r?.error) toast.error(r.error)
      else {
        toast.success('Konular kaydedildi.')
        router.refresh()
      }
    })
  }

  return (
    <li className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:items-start">
      <div className="min-w-0 pt-1">
        <p className="truncate text-sm font-medium">{section.title}</p>
        {section.pages && <p className="text-xs text-muted-foreground">sf. {section.pages}</p>}
      </div>
      <div className="flex flex-col items-start gap-2 lg:flex-row">
        <div className="w-full min-w-0 lg:flex-1">
          <TopicMultiSelect topics={topics} selectedIds={ids} onChange={setIds} filtered={topicsFiltered} suggestFor={section.title} />
        </div>
        {dirty && (
          <Button size="sm" disabled={pending} onClick={save}>
            {pending ? <Loader2 className="animate-spin" /> : <Save />}
            Kaydet
          </Button>
        )}
      </div>
    </li>
  )
}
