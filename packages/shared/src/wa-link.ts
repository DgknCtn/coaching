/** Kayıtlı telefonun WhatsApp sohbeti; numara anlaşılamıyorsa null (yanlış kişiye yazılmasın). */
export function waLink(phone: string | null | undefined): string | null {
  const raw = (phone ?? '').trim()
  const digits = raw.replace(/\D/g, '')
  const number = raw.startsWith('+')
    ? digits
    : digits.startsWith('00')
      ? digits.slice(2)
      : /^0?5\d{9}$/.test(digits)
        ? `90${digits.replace(/^0/, '')}`
        : /^905\d{9}$/.test(digits)
          ? digits
          : ''
  return number.length >= 10 && number.length <= 15 ? `https://wa.me/${number}` : null
}
