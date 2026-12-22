// DENEMESİ BİTMEK ÜZERE OLAN ALANLAR (İnceleme raporu §6.5, 06.12.2026).
//
// Satış takibi için: denemesi 48 saat içinde bitecek ve henüz ödev
// döngüsüne girmemiş (son 7 günde ödev yok) alanlar. Bunlar kendiliğinden
// satın almaya en az yakın olanlar; bir telefon ya da e-posta en çok
// burada fark yaratır. Saf hesap: veri admin_list_workspaces'tan.

export interface TrialWorkspaceRow {
  workspace_id: string
  workspace_name: string
  owner_name: string | null
  owner_email: string | null
  plan: string
  status: string
  trial_ends_at: string | null
  active_students: number | null
  homework_7d: number | null
}

export interface TrialFollowup {
  row: TrialWorkspaceRow
  hoursLeft: number
  /** Neden listede: tek satırlık, satışçının ilk cümlesi. */
  reason: string
}

export const FOLLOWUP_WINDOW_HOURS = 48

export function trialFollowups(rows: TrialWorkspaceRow[], now: Date = new Date()): TrialFollowup[] {
  const out: TrialFollowup[] = []
  for (const r of rows) {
    if (r.plan !== 'trial' || r.status !== 'active' || !r.trial_ends_at) continue
    const hoursLeft = (new Date(r.trial_ends_at).getTime() - now.getTime()) / 3_600_000
    if (!(hoursLeft > 0 && hoursLeft <= FOLLOWUP_WINDOW_HOURS)) continue
    const students = Number(r.active_students ?? 0)
    const homework = Number(r.homework_7d ?? 0)
    if (students > 0 && homework > 0) continue
    out.push({
      row: r,
      hoursLeft: Math.round(hoursLeft),
      reason: students === 0 ? 'Hiç öğrenci eklememiş' : 'Öğrencisi var, son 7 günde ödev vermemiş',
    })
  }
  return out.sort((a, b) => a.hoursLeft - b.hoursLeft)
}

/** Yöneticinin kendi e-postasından göndereceği taslak (mailto). */
export function followupMailto(f: TrialFollowup, brandName: string): string | null {
  if (!f.row.owner_email) return null
  const first = f.row.owner_name?.trim().split(/\s+/)[0]
  const subject = `${brandName} denemeniz hakkında`
  const body = [
    first ? `Merhaba ${first},` : 'Merhaba,',
    '',
    `${brandName} deneme süreniz yakında bitiyor. Kurulumda takıldığınız bir yer olduysa birlikte bakabiliriz; ilk öğrenciyi eklemek ve ilk ödevi vermek birkaç dakika sürüyor.`,
    '',
    'Uygun olduğunuz bir zamanı yazarsanız kısa bir görüşme ayarlayalım.',
  ].join('\n')
  return `mailto:${f.row.owner_email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}
