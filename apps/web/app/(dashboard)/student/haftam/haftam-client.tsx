'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { HaftamView } from '@iz/shared/loaders/haftam'
import { countWork, unplannedItems, weekLine } from '@iz/shared/week-day'
import { WeekTrail } from '@/components/shared/week-trail'
import { cn } from '@/lib/utils'
import { DayColumn } from './day-column'
import { DayView, dayName } from './day-view'
import { WeekPool } from './week-pool'

// HAFTAM (web-ux-plan §2.5): tek cümle ve iz, sonra yalnız seçili günün işi.
// Bütün hafta ve güne koyma aşağıda kapalı durur; sürükleyip bırakma orada.

export function HaftamClient({ view }: { view: HaftamView }) {
  const [selected, setSelected] = useState(view.today)
  const day = view.days.find(d => d.date === selected) ?? view.days.find(d => d.date === view.today) ?? view.days[0]
  const waiting = countWork(unplannedItems(view))
  if (!day) return null

  return (
    <div className="space-y-6">
      <section aria-label="Haftanın izi" className="mx-auto max-w-2xl rounded-[20px] border bg-card p-4">
        <div className="relative mx-auto max-w-lg">
          <WeekTrail days={view.trail} today={view.today} />
          <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${view.days.length}, minmax(0, 1fr))` }}>
            {view.days.map(d => (
              <button
                key={d.date}
                type="button"
                onClick={() => setSelected(d.date)}
                aria-pressed={d.date === day.date}
                aria-label={dayName(d, view.today)}
                className={cn(
                  'rounded-xl border-2 border-transparent outline-none transition-colors hover:border-border focus-visible:ring-3 focus-visible:ring-ring/50',
                  d.date === day.date && 'border-primary/50'
                )}
              />
            ))}
          </div>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">{weekLine(view)}</p>
      </section>

      <div className="mx-auto max-w-2xl">
        <DayView key={day.date} view={view} day={day} />
      </div>

      <details className="group mx-auto max-w-2xl rounded-[20px] border bg-card open:max-w-none">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-5 py-3 font-medium [&::-webkit-details-marker]:hidden">
          <span className="flex-1">{waiting > 0 ? `Haftanın tamamı: ${waiting} çalışma gün bekliyor` : 'Haftanın tamamı'}</span>
          <ChevronDown aria-hidden className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-4 border-t p-4">
          <WeekPool cards={view.unplanned} tasks={view.poolTasks} days={view.days} today={view.today} currentFlowId={view.flowId} courses={view.courses} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
            {view.days.map(d => (
              <DayColumn key={d.date} day={d} days={view.days} today={view.today} currentFlowId={view.flowId} />
            ))}
          </div>
        </div>
      </details>
    </div>
  )
}
