import type { AttentionItem, AttentionTarget } from './attention'
import type { DeletionRow, Revenue } from './types'

// YAPILACAKLAR: Genel Bakış'ın ilk bölümü (web ve mobil). adminAttention
// yalnız sayı verir; burada her iş adıyla ve kendi sayfasına bağlı durur.
// Saf: saati çağıran verir.

export type InboxTarget = AttentionTarget | 'kutuphane'

export interface InboxTicket {
  ticket_id: string
  workspace_name: string
  subject: string
  status: string
  last_message_at: string
}

/** `null`: kaynak alınamadı (boş ile karıştırılmaz). */
export interface InboxSources {
  revenue: Revenue | null
  tickets: InboxTicket[] | null
  deletions: DeletionRow[] | null
  submissions: { library_status: string }[] | null
}

export interface InboxItem {
  id: string
  tone: 'destructive' | 'warning'
  title: string
  detail: string
  target: InboxTarget
  workspaceId?: string
  ticketId?: string
}

const HOUR = 3_600_000
const DAY = 24 * HOUR
const TRIAL_DAYS = 7
const LICENSE_DAYS = 14

/** "open": sıra bizde. "answered": yanıt verildi, sıra müşteride. */
export function ticketWait(t: Pick<InboxTicket, 'status' | 'last_message_at'>, now: number): { ours: boolean; days: number } {
  return { ours: t.status === 'open', days: Math.floor((now - Date.parse(t.last_message_at)) / DAY) }
}

export function adminInbox(src: InboxSources, now: number): InboxItem[] {
  // `order`: aynı acillikte küçük olan üstte (en eski bekleyen, en yakın bitiş).
  const out: (InboxItem & { order: number })[] = []

  for (const t of src.tickets ?? []) {
    const { ours, days } = ticketWait(t, now)
    if (!ours) continue
    out.push({
      id: `talep-${t.ticket_id}`,
      tone: days >= 2 ? 'destructive' : 'warning',
      title: t.subject,
      detail: `${t.workspace_name} · ${days >= 1 ? `${days} gündür yanıt bekliyor` : 'bugün yazdı'}`,
      target: 'talepler',
      ticketId: t.ticket_id,
      order: Date.parse(t.last_message_at) - now,
    })
  }

  for (const o of src.revenue?.pending ?? []) {
    // İlk saat ödeme ekranı hâlâ açık olabilir.
    if (now - Date.parse(o.created_at) <= HOUR) continue
    out.push({
      id: `odeme-${o.order_id}`,
      tone: o.has_token ? 'warning' : 'destructive',
      title: o.workspace_name,
      detail: o.has_token ? 'Ödemeyi yarıda bıraktı' : 'Ödemesi sağlayıcıyla eşleşmedi, elle bakılmalı',
      target: 'gelir',
      workspaceId: o.workspace_id,
      order: Date.parse(o.created_at) - now,
    })
  }

  for (const e of src.revenue?.expiring ?? []) {
    const left = Math.max(0, Math.ceil((Date.parse(e.ends_at) - now) / DAY))
    if (left > (e.kind === 'trial' ? TRIAL_DAYS : LICENSE_DAYS)) continue
    out.push({
      id: `bitis-${e.kind}-${e.workspace_id}`,
      tone: left <= 3 ? 'destructive' : 'warning',
      title: e.workspace_name,
      detail: `${e.kind === 'trial' ? 'Denemesi' : 'Planı'} ${left <= 1 ? '24 saat içinde' : `${left} gün sonra`} bitiyor`,
      target: 'gelir',
      workspaceId: e.workspace_id,
      order: left * DAY,
    })
  }

  for (const d of src.deletions ?? []) {
    if (d.status !== 'pending' || Date.parse(d.execute_after) > now) continue
    out.push({
      id: `silme-${d.request_id}`,
      tone: 'destructive',
      title: d.workspace_name,
      detail: 'Silme talebinin süresi doldu, yürütülmeli',
      target: 'uyum',
      order: Date.parse(d.execute_after) - now,
    })
  }

  const waiting = (src.submissions ?? []).filter(s => s.library_status === 'pending').length
  if (waiting > 0)
    out.push({ id: 'oneri', tone: 'warning', title: `${waiting} kütüphane önerisi karar bekliyor`, detail: 'Koçların ortak havuza önerdiği kaynaklar', target: 'kutuphane', order: Infinity })

  return out
    .sort((a, b) => Number(b.tone === 'destructive') - Number(a.tone === 'destructive') || (a.order === b.order ? 0 : a.order - b.order))
    .map(({ order: _order, ...item }) => item)
}

/** Birleşik listede acil olan hep üstte; aynı acillikte sıra korunur. */
export function urgentFirst<T extends { tone: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => Number(b.tone === 'destructive') - Number(a.tone === 'destructive'))
}

/** Adıyla listelenen konuların sayı uyarısı yinelenmez; kaynağı düşen konununki kalır. */
export function uncoveredAttention(attention: AttentionItem[], src: InboxSources): AttentionItem[] {
  const covered: Partial<Record<AttentionTarget, boolean>> = { gelir: !!src.revenue, talepler: !!src.tickets, uyum: !!src.deletions }
  return attention.filter(a => !covered[a.target])
}
