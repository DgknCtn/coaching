import type { Overview, SystemStatus } from './types'

// YÖNETİCİ "DİKKAT GEREKTİRENLER" (web /admin ve mobil yönetici paneli).
// Yalnız gerçekten bir şey varsa madde çıkar: her gün görünen "her şey
// yolunda" kartı gürültüdür. Hedef, ilgili yönetim bölümü (web'de
// /admin/<hedef>, mobilde aynı adlı ekran ya da web bağlantısı).

export type AttentionTarget = 'gelir' | 'talepler' | 'musteriler' | 'uyum' | 'sistem'
export type AttentionItem = { tone: 'destructive' | 'warning'; text: string; target: AttentionTarget }

export function adminAttention(overview: Overview | null, system: SystemStatus | null, now = Date.now()): AttentionItem[] {
  const out: AttentionItem[] = []
  if (overview) {
    if (overview.expiring_trials > 0)
      out.push({ tone: 'destructive', text: `${overview.expiring_trials} denemenin bitmesine 3 gün ya da daha az kaldı`, target: 'gelir' })
    if (overview.unmatched_orders > 0)
      out.push({ tone: 'destructive', text: `${overview.unmatched_orders} sipariş ödeme belirteci olmadan açık — elle mutabakat gerekiyor`, target: 'gelir' })
    if (overview.awaiting_payment > 0)
      out.push({ tone: 'warning', text: `${overview.awaiting_payment} çalışma alanında tamamlanmamış ödeme var`, target: 'gelir' })
    if (overview.open_tickets > 0) out.push({ tone: 'warning', text: `${overview.open_tickets} açık destek talebi bekliyor`, target: 'talepler' })
    if (overview.at_student_limit > 0)
      out.push({ tone: 'warning', text: `${overview.at_student_limit} çalışma alanı öğrenci limitine ulaştı`, target: 'musteriler' })
  }
  if (system) {
    if (system.deletion_due > 0) out.push({ tone: 'destructive', text: `${system.deletion_due} silme talebinin süresi doldu — yürütülmeli`, target: 'uyum' })
    if (system.purge_overdue > 0)
      out.push({ tone: 'destructive', text: `${system.purge_overdue} giriş kaydında 90 günlük kişisel veri temizlenmemiş`, target: 'sistem' })
    const lastPurge = system.cron.find(c => c.job === 'purge-auth-events')
    if (!lastPurge || new Date(lastPurge.started_at).getTime() < now - 2 * 86_400_000)
      out.push({ tone: 'warning', text: 'Saklama temizliği son 48 saatte çalışmadı', target: 'sistem' })
    else if (lastPurge.ok === false) out.push({ tone: 'destructive', text: 'Son saklama temizliği başarısız oldu', target: 'sistem' })
  }
  return out
}
