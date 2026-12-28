'use client'

import { useState } from 'react'
import { Check, ChevronDown, ChevronRight, Copy } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { WorkProgress } from '@/components/shared/work-progress'
import type { HomeworkDetailBook } from '@/lib/homework-detail'
import { formatUnitCount } from '@/lib/unit-labels'
import { cn } from '@/lib/utils'
import { workSentence, type WorkSummary } from '@iz/shared/work-summary'

interface HomeworkBatchRowProps {
  title: string | null
  dueDate: string
  /**
   * Çubuk ve ortak cümle (web-ux-plan §2.0). Aktif yükten çıkarılmış
   * ödevde verilmez: o iş artık beklenmiyor, "gecikti" de denmez.
   */
  summary?: WorkSummary
  /** Cümlenin yanında "Kopyala" (yalnız koçta, Revize 4.1 D6). */
  copySummary?: boolean
  /** Özetin altında tek satır (öğretmende plan sonucu). */
  footer?: React.ReactNode
  /** Başlık yokken tarihin hangi biçimde yazılacağı. */
  dateStyle?: Intl.DateTimeFormatOptions
  /**
   * Açılabilir içerik detayı (R6-06): kaynak > bölüm > aralık.
   * Verilmezse kart bugünkü gibi kompakt ve statik kalır.
   */
  detail?: HomeworkDetailBook[]
  /** Ödev notu (R6-05). Boşsa detayda hiç başlık gösterilmez. */
  note?: string | null
}

const defaultDateStyle: Intl.DateTimeFormatOptions = {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
}

const formatDate = (value: string, style: Intl.DateTimeFormatOptions) =>
  new Date(value).toLocaleDateString('tr-TR', style)

/**
 * Ödev paketi satırı.
 *
 * Kapalıyken kompakt kalır (kabul #40); açıldığında hangi kaynak/bölüm/
 * aralıkların verildiğini gösterir. Açma/kapama YALNIZ görsel bir durumdur —
 * ödevin durumunu değiştirmez ve sunucuya hiçbir şey yazmaz (#44).
 */
export function HomeworkBatchRow({
  title,
  dueDate,
  summary,
  copySummary = false,
  footer,
  dateStyle = defaultDateStyle,
  detail,
  note,
}: HomeworkBatchRowProps) {
  const [open, setOpen] = useState(false)

  const isOverdue = !!summary && summary.overdue > 0
  const isComplete = !!summary && summary.total > 0 && summary.approved === summary.total
  const label = title ?? formatDate(dueDate, dateStyle)

  const trimmedNote = note?.trim()
  const expandable = (detail?.length ?? 0) > 0 || Boolean(trimmedNote)

  const header = (
    <div className="flex items-start gap-2 p-4">
      {expandable &&
        (open ? (
          <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        ))}
      <div className="min-w-0 flex-1">
        {/* Ad ilk satırda TEK BAŞINA (G1): telefonda rozet ve sayaçla aynı
            satırda hiç görünmüyordu. */}
        <p className="text-sm font-medium">{label}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          Teslim: {formatDate(dueDate, defaultDateStyle)}
          {isOverdue && <Badge variant="warning">Süresi geçti</Badge>}
          {isComplete && <Badge variant="success">Tamamlandı</Badge>}
        </div>
        {summary && <WorkProgress summary={summary} label={label} className="mt-3 max-w-md" action={copySummary && <CopySentence text={workSentence(summary)} />} />}
        {footer && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground tabular-nums">{footer}</div>
        )}
      </div>
    </div>
  )

  if (!expandable) return header

  return (
    <div>
      {copySummary ? (
        // Düğme içinde düğme olmaz: satırı açan düğme başlığın üstüne serilir,
        // "Kopyala" onun da üstünde durur.
        <div className={cn('relative transition-colors hover:bg-muted/40', open && 'bg-muted/20')}>
          {header}
          <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label={`${label}: içindekiler`} className="absolute inset-0 w-full" />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(o => !o)}
          aria-expanded={open}
          className={cn('w-full text-left transition-colors hover:bg-muted/40', open && 'bg-muted/20')}
        >
          {header}
        </button>
      )}

      {open && (
        <div className="space-y-3 border-t bg-muted/20 px-4 py-3">
          {detail?.map(book => (
            <div key={book.bookTitle} className="space-y-1">
              <p className="flex items-baseline justify-between gap-2 text-xs font-medium">
                <span className="truncate">{book.bookTitle}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {formatUnitCount(book.count, book.trackingMode)}
                </span>
              </p>
              <ul className="space-y-0.5">
                {book.sections.map(section => (
                  <li
                    key={section.title}
                    className="flex items-start justify-between gap-2 text-xs text-muted-foreground"
                  >
                    <span className="truncate">{section.title}</span>
                    <span className="shrink-0 tabular-nums">→ {section.units}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {trimmedNote && (
            <p className="border-t pt-2 text-xs">
              <span className="font-medium">Not: </span>
              <span className="text-muted-foreground">{trimmedNote}</span>
            </p>
          )}
        </div>
      )}
    </div>
  )
}

function CopySentence({ text }: { text: string | null }) {
  const [copied, setCopied] = useState(false)
  if (!text) return null
  async function copy() {
    try {
      await navigator.clipboard.writeText(text!)
    } catch {
      toast.error('Metin kopyalanamadı.')
      return
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <button
      type="button"
      onClick={copy}
      className="relative z-10 inline-flex items-center gap-1 rounded-md border bg-card px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground max-md:py-2"
    >
      {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
      <span aria-live="polite">{copied ? 'Kopyalandı' : 'Kopyala'}</span>
    </button>
  )
}
