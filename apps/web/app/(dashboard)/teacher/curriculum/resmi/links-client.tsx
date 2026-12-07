'use client'

import { useState, useTransition } from 'react'
import { Loader2, Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { nodeLabel, type CurriculumCourse, type CurriculumNode } from '@iz/shared/curriculum-catalog'
import { suggestNodeForSection } from '@iz/shared/curriculum-match'
import { setScopeCourseAction, setTopicCurriculumLinksAction } from '../actions'

export interface ScopeRow {
  id: string
  name: string
  courseId: string | null
  topics: { id: string; name: string; nodes: CurriculumNode[] }[]
}

const keyOf = (n: CurriculumNode) => (n.outcomeId ? `o:${n.themeId}:${n.outcomeId}` : `t:${n.themeId}`)
const parseKey = (k: string): CurriculumNode => {
  const [kind, themeId, outcomeId] = k.split(':')
  return { themeId, outcomeId: kind === 'o' ? outcomeId : null }
}

function NodeOptions({ course }: { course: CurriculumCourse }) {
  return (
    <>
      {course.themes.map(t => (
        <optgroup key={t.id} label={`${t.ord}. Tema: ${t.name}`}>
          <option value={`t:${t.id}`}>{nodeLabel(t, null).replace(' — karma / tekrar sayfaları', ' (tema geneli)')}</option>
          {t.outcomes.map(o => (
            <option key={o.id} value={`o:${t.id}:${o.id}`}>
              {nodeLabel(t, o)}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  )
}

function TopicLinks({ topic, course, courses }: { topic: ScopeRow['topics'][number]; course: CurriculumCourse; courses: CurriculumCourse[] }) {
  const [nodes, setNodes] = useState(topic.nodes)
  const [pending, start] = useTransition()
  const suggestion = nodes.length === 0 ? suggestNodeForSection(topic.name, course.themes) : null

  const label = (n: CurriculumNode) => {
    for (const c of courses) {
      const t = c.themes.find(x => x.id === n.themeId)
      if (t) {
        const o = n.outcomeId ? (t.outcomes.find(x => x.id === n.outcomeId) ?? null) : null
        return o ? o.code : `${t.ord}. Tema (genel)`
      }
    }
    return '?'
  }

  function save(next: CurriculumNode[]) {
    const prev = nodes
    setNodes(next)
    start(async () => {
      const r = await setTopicCurriculumLinksAction(topic.id, next)
      if (r?.error) {
        setNodes(prev)
        toast.error(r.error)
      }
    })
  }

  return (
    <li className="space-y-1.5 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 text-sm">{topic.name}</span>
        {pending && <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-hidden />}
        {nodes.map(n => (
          <span key={keyOf(n)} className="inline-flex items-center gap-1 rounded-full border bg-muted px-2 py-0.5 font-mono text-xs">
            {label(n)}
            <button type="button" aria-label={`${label(n)} bağını kaldır`} onClick={() => save(nodes.filter(x => keyOf(x) !== keyOf(n)))}>
              <X className="size-3" />
            </button>
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect
          aria-label={`${topic.name} için çıktı ekle`}
          className="max-w-md"
          value=""
          disabled={pending || nodes.length >= 20}
          onChange={e => {
            if (!e.target.value) return
            const n = parseKey(e.target.value)
            if (!nodes.some(x => keyOf(x) === keyOf(n))) save([...nodes, n])
          }}
        >
          <option value="">+ Öğrenme çıktısı bağla</option>
          <NodeOptions course={course} />
        </NativeSelect>
        {suggestion && (
          <Button type="button" size="xs" variant="outline" onClick={() => save([suggestion])}>
            <Sparkles />
            Öneri: {label(suggestion)}
          </Button>
        )}
      </div>
    </li>
  )
}

export function OfficialLinksClient({ scopes, courses }: { scopes: ScopeRow[]; courses: CurriculumCourse[] }) {
  const [courseOf, setCourseOf] = useState<Record<string, string>>(() =>
    Object.fromEntries(scopes.map(s => [s.id, s.courseId ?? '']))
  )
  const [, start] = useTransition()

  if (scopes.length === 0) {
    return <p className="text-sm text-muted-foreground">Henüz dersiniz yok; önce bir müfredat şablonu ya da öğrenci akışı kurun.</p>
  }

  return (
    <div className="space-y-6">
      {scopes.map(s => {
        const course = courses.find(c => c.id === courseOf[s.id])
        return (
          <section key={s.id} className="space-y-3 rounded-lg border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold">{s.name}</h2>
              <div className="w-60">
                <NativeSelect
                  aria-label={`${s.name} resmî dersi`}
                  value={courseOf[s.id]}
                  onChange={e => {
                    const id = e.target.value
                    setCourseOf(prev => ({ ...prev, [s.id]: id }))
                    start(async () => {
                      const r = await setScopeCourseAction(s.id, id || null)
                      if (r?.error) toast.error(r.error)
                    })
                  }}
                >
                  <option value="">Resmî ders seçin</option>
                  {courses.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>
            {!course ? (
              <p className="text-sm text-muted-foreground">Konuları bağlamak için resmî dersi seçin.</p>
            ) : s.topics.length === 0 ? (
              <p className="text-sm text-muted-foreground">Bu derste konu yok.</p>
            ) : (
              <ul className="divide-y">
                {s.topics.map(t => (
                  <TopicLinks key={t.id} topic={t} course={course} courses={courses} />
                ))}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}
