import type { WorkspaceRow } from '@iz/shared/admin/types'
import { daysLeft } from '@/lib/plans'

// MÜŞTERİ GÖRÜNÜMLERİ: "bugün kime bakmalıyım" sorusunun hazır süzgeçleri.

export const CUSTOMER_VIEWS = [
  { value: 'bitiyor', label: 'Süresi yaklaşan' },
  { value: 'sessiz', label: 'Sessiz' },
  { value: 'odeme', label: 'Ödemesi yarım' },
  { value: 'yeni', label: 'Yeni' },
] as const
export type CustomerView = (typeof CUSTOMER_VIEWS)[number]['value']

const DAY = 86_400_000
const endsAt = (r: WorkspaceRow) => (r.plan === 'trial' ? r.trial_ends_at : r.license_ends_at)
const age = (iso: string | null, now: number) => (iso ? now - Date.parse(iso) : Infinity)

/** Görünümün satırları, en çok ilgi isteyen üstte. */
export function customerView(rows: readonly WorkspaceRow[], view: CustomerView, now = Date.now()): WorkspaceRow[] {
  const active = rows.filter(r => r.status === 'active')
  switch (view) {
    case 'bitiyor':
      return active
        .map(r => ({ r, left: daysLeft(endsAt(r)) }))
        .filter((x): x is { r: WorkspaceRow; left: number } => x.left !== null && x.left > 0 && x.left <= 14)
        .sort((a, b) => a.left - b.left)
        .map(x => x.r)
    case 'sessiz':
      // Öğrencisi olan ama 7 gündür öğretmeni girmeyen alan.
      return active
        .filter(r => r.active_students > 0 && age(r.teacher_last_login_at, now) >= 7 * DAY)
        .sort((a, b) => b.active_students - a.active_students)
    case 'odeme':
      return active.filter(r => r.pending_order_kurus > 0).sort((a, b) => b.pending_order_kurus - a.pending_order_kurus)
    case 'yeni':
      return active.filter(r => age(r.created_at, now) <= 14 * DAY).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
  }
}
