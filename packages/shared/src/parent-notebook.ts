import type { ParentNotebookSummary } from './loaders/parent-overview'
import type { MistakeReason } from './mistakes/reasons'
import { formatNet } from './mistakes/net'

/** Neden, bu kadar kayıttan önce söylenmez: iki yanlış bir eğilim değildir. */
const MIN_FOR_REASON = 10

/** Etiket değil cümle: "Dikkatsizlik" evde tartışma başlatır, bu cümle başlatmaz. */
const REASON_LINE: Record<MistakeReason, string> = {
  bilgi_eksik: 'En çok yeni öğrendiği konularda takılıyor.',
  kavram_yanilgisi: 'En çok benzer kavramları ayırt ederken takılıyor.',
  islem_hatasi: 'En çok işlem adımlarında takılıyor.',
  dikkatsizlik: 'En çok dikkat gerektiren sorularda takılıyor.',
  yanlis_okuma: 'En çok uzun soru metinlerinde takılıyor.',
  sure_yetmedi: 'En çok süreyi yetiştirmekte zorlanıyor.',
}

/** Veliye soru çözümü ve hata defteri, sade cümlelerle. Kayıt yoksa tek cümle. */
export function parentNotebookLines(s: ParentNotebookSummary): string[] {
  const mistakes = s.in_review + s.learned
  const lines = [
    s.questions_7d > 0
      ? `Son 7 günde ${s.active_days_7d} gün çalışıp ${s.questions_7d} soru çözdü, ${formatNet(Number(s.net_7d))} net.`
      : 'Bu hafta soru kaydı girilmedi.',
  ]
  if (mistakes > 0) {
    lines.push(
      [s.learned > 0 && `${s.learned} hatasını öğrendi`, s.in_review > 0 && `${s.in_review} hatası tekrarda`].filter(Boolean).join(', ') + '.'
    )
  }
  if (mistakes >= MIN_FOR_REASON && s.top_reason && REASON_LINE[s.top_reason]) lines.push(REASON_LINE[s.top_reason])
  return lines
}
