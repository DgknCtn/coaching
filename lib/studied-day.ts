// ÇALIŞMA GÜNÜ (Revize 2.0.1 §2). Onay ekranında görünen gün:
// öğrencinin bildirdiği gün, yoksa gönderdiği gün (İstanbul). Koruma
// havuzunun "son temas"ı onaylanınca bu günden okunur.

export function studiedDay(studiedOn: string | null | undefined, submittedAt: string | null | undefined): string | null {
  if (studiedOn) return studiedOn
  if (!submittedAt) return null
  return new Date(submittedAt).toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' })
}

export function studiedDayLabel(day: string | null): string | null {
  if (!day) return null
  const d = new Date(`${day}T12:00:00Z`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
  return `Çalışma günü: ${d}`
}
