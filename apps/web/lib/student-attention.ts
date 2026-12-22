/**
 * "Son durum / temas" sütunu için göreli zaman. Uygulamaya giriş
 * zamanını değil, öğrencinin gönderdiği son planlı bildirimi anlatır.
 */
export function formatRelativeTime(value: string | null | undefined, now = Date.now()): string {
  if (!value) return 'Hiç'

  const minutes = Math.floor((now - new Date(value).getTime()) / 60_000)
  if (minutes < 1) return 'Az önce'
  if (minutes < 60) return `${minutes} dk önce`

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} saat önce`

  const days = Math.floor(hours / 24)
  if (days < 30) return `${days} gün önce`

  return new Date(value).toLocaleDateString('tr-TR')
}

const MOOD_LABELS: Record<string, string> = {
  iyi: 'İyi gidiyor',
  idare_eder: 'İdare eder',
  zorlaniyorum: 'Zorlanıyorum',
}

export function moodLabel(mood: string | null | undefined): string {
  return mood ? (MOOD_LABELS[mood] ?? mood) : '—'
}
