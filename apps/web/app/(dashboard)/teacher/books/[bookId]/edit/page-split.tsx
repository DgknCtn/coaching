'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Loader2, Scissors } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import type { TopicOption } from '@/components/shared/topic-multi-select'
import { nodeLabel } from '@iz/shared/curriculum-catalog'
import { useCurriculumThemes } from './curriculum-context'
import { sectionSplitPreviewAction, splitSectionByPagesAction } from '../actions'
import type { SubsectionRow } from './subsection-list'

// SAYFA KİTABINDA ALT BÖLÜMLER (İz Revize 3.0 · Ekran 5).
//
// Bölünmemiş bölümde "Sayfa aralığına böl": alt bölüm adı (kitaptaki
// gibi), sayfa aralığı ve müfredat konusu. Aralıklar boşluksuz ve
// çakışmasız; her satırın başı bir öncekinin bitişinden türetilir.
// Bölünmüş bölümde alt bölümler salt okunur listelenir; konu eşlemesi
// "Konuları toplu eşle" ekranında.

type Part = { title: string; end: string; topicId: string; node: string }

export function PageSubsections({
  bookId,
  sectionId,
  sectionTitle,
  subsections,
  topics,
}: {
  bookId: string
  sectionId: string
  sectionTitle: string
  subsections: SubsectionRow[]
  topics: TopicOption[]
}) {
  const topicName = new Map(topics.map(t => [t.id, t.name]))
  if (subsections.length > 0) {
    return (
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-muted-foreground">Alt bölümler (sayfa aralığına göre)</p>
        <ul className="divide-y rounded-md border text-sm">
          {subsections.map(s => (
            <li key={s.id} className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-2">
              <span>{s.title}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {s.pageStart !== undefined && s.pageStart !== null ? `sf. ${s.pageStart}–${s.pageEnd}` : `${s.testCount} sayfa`}
                {' · '}
                {s.topicIds.length ? s.topicIds.map(id => topicName.get(id) ?? 'Konu').join(', ') : 'konu eşlenmedi'}
              </span>
            </li>
          ))}
        </ul>
      </div>
    )
  }
  return <SplitDialog bookId={bookId} sectionId={sectionId} sectionTitle={sectionTitle} topics={topics} />
}

function SplitDialog({ bookId, sectionId, sectionTitle, topics }: { bookId: string; sectionId: string; sectionTitle: string; topics: TopicOption[] }) {
  const [open, setOpen] = useState(false)
  const [pending, start] = useTransition()
  const [range, setRange] = useState<{ first: number; last: number; batches: number; completed: number } | null>(null)
  // Resmî müfredat (187): kitabın dersine ait temalar varsa her parça bir
  // öğrenme çıktısına ya da temaya bağlanabilir. Sayfa aralığının sınırı
  // çıktının sınırıdır, bölüm adının değil (Müfredat Mantığı).
  const themes = useCurriculumThemes()
  const [parts, setParts] = useState<Part[]>([
    { title: '', end: '', topicId: '', node: '' },
    { title: '', end: '', topicId: '', node: '' },
  ])

  function onOpen(v: boolean) {
    setOpen(v)
    if (v && !range) {
      start(async () => {
        const r = await sectionSplitPreviewAction(sectionId)
        if (r.error !== undefined) {
          toast.error(r.error)
          setOpen(false)
          return
        }
        setRange({ first: r.firstPage!, last: r.lastPage!, batches: r.batches!, completed: r.completedUnits! })
      })
    }
  }

  // Satırın başı: ilk satırda bölümün ilk sayfası, sonra bir öncekinin bitişi + 1.
  const starts = parts.map((_, i) => (i === 0 ? (range?.first ?? 0) : Number(parts[i - 1].end) + 1))
  const ends = parts.map((p, i) => (i === parts.length - 1 ? (range?.last ?? 0) : Number(p.end)))
  const valid =
    !!range &&
    parts.every((p, i) => p.title.trim() && Number.isInteger(ends[i]) && ends[i] >= starts[i] && (i === parts.length - 1 || ends[i] < range.last))

  const set = (i: number, patch: Partial<Part>) => setParts(prev => prev.map((p, j) => (j === i ? { ...p, ...patch } : p)))

  function save() {
    start(async () => {
      const r = await splitSectionByPagesAction(
        bookId,
        sectionId,
        parts.map((p, i) => {
          const [kind, themeId, outcomeId] = p.node.split(':')
          return {
            title: p.title,
            pageStart: starts[i],
            pageEnd: ends[i],
            topicIds: p.topicId ? [p.topicId] : [],
            ...(p.node ? { themeId, outcomeId: kind === 'o' ? outcomeId : null } : {}),
          }
        })
      )
      if (r.error !== undefined) return void toast.error(r.error)
      toast.success(`Bölüm ayrıldı: ${r.units} sayfa ve ${r.homeworkItems} ödev kalemi alt bölümlere taşındı.`)
      setOpen(false)
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpen}>
      <DialogTrigger
        render={
          <Button size="xs" variant="outline">
            <Scissors className="size-3" /> Sayfa aralığına böl
          </Button>
        }
      />
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Bölümü sayfa aralığına böl</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          {sectionTitle}
          {range ? ` · sf. ${range.first}–${range.last}` : ''}
        </p>
        {!range ? (
          <p className="text-sm text-muted-foreground">
            <Loader2 className="mr-1 inline size-4 animate-spin" /> Bölüm okunuyor…
          </p>
        ) : (
          <>
            <p className="rounded-md border bg-muted/40 px-3 py-2 text-sm">
              Bu bölümden verilmiş {range.batches} ödev ve {range.completed} onaylı sayfa, sayfa numarasına göre alt bölümlere dağılır.
              Hiçbir kayıt silinmez.
            </p>
            <div className="overflow-x-auto">
              <table className={themes.length > 0 ? 'w-full min-w-[760px] text-sm' : 'w-full min-w-[520px] text-sm'}>
                <thead className="text-xs text-muted-foreground">
                  <tr>
                    <th className="py-1 text-left font-medium">Alt bölüm (ad kitaptan)</th>
                    <th className="py-1 text-left font-medium">Sayfa</th>
                    <th className="py-1 text-left font-medium">Müfredat konusu</th>
                    {themes.length > 0 && <th className="py-1 pl-2 text-left font-medium">Resmî müfredat</th>}
                  </tr>
                </thead>
                <tbody>
                  {parts.map((p, i) => (
                    <tr key={i} className="border-t align-top">
                      <td className="py-1.5 pr-2">
                        <Input aria-label={`${i + 1}. alt bölümün adı`} value={p.title} maxLength={200} onChange={e => set(i, { title: e.target.value })} placeholder="ör. Trigonometrik oranlar" />
                      </td>
                      <td className="whitespace-nowrap py-1.5 pr-2 tabular-nums">
                        {Number.isFinite(starts[i]) && starts[i] > 0 ? starts[i] : '?'}–
                        {i === parts.length - 1 ? (
                          range.last
                        ) : (
                          <Input
                            aria-label={`${i + 1}. alt bölümün son sayfası`}
                            className="ml-1 inline-block w-20"
                            inputMode="numeric"
                            value={p.end}
                            onChange={e => set(i, { end: e.target.value.replace(/\D/g, '') })}
                          />
                        )}
                      </td>
                      <td className="py-1.5">
                        <NativeSelect aria-label={`${i + 1}. alt bölümün konusu`} value={p.topicId} onChange={e => set(i, { topicId: e.target.value })}>
                          <option value="">Konu seçin (isteğe bağlı)</option>
                          {topics.map(t => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </NativeSelect>
                      </td>
                      {themes.length > 0 && (
                        <td className="py-1.5 pl-2">
                          <NativeSelect aria-label={`${i + 1}. alt bölümün resmî müfredat bağı`} value={p.node} onChange={e => set(i, { node: e.target.value })}>
                            <option value="">Üst bölümden / seçilmedi</option>
                            {themes.map(t => (
                              <optgroup key={t.id} label={`${t.ord}. Tema: ${t.name}`}>
                                <option value={`t:${t.id}`}>{nodeLabel(t, null)}</option>
                                {t.outcomes.map(o => (
                                  <option key={o.id} value={`o:${t.id}:${o.id}`}>
                                    {nodeLabel(t, o)}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </NativeSelect>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <div className="flex gap-2">
                <Button size="xs" variant="outline" disabled={parts.length >= 20} onClick={() => setParts(prev => [...prev, { title: '', end: '', topicId: '', node: '' }])}>
                  Alt bölüm ekle
                </Button>
                {parts.length > 2 && (
                  <Button size="xs" variant="ghost" onClick={() => setParts(prev => prev.slice(0, -1))}>
                    Son satırı kaldır
                  </Button>
                )}
              </div>
              <Button disabled={pending || !valid} onClick={save}>
                {pending && <Loader2 className="animate-spin" />}
                Kaydet
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
