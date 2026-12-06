// Yönlendirme sonrası dönülecek adres: yalnız site içi yol. "//evil.com"
// ya da "https://..." açık yönlendirmeye dönüşmesin.
export function safeNextPath(value: string | null | undefined, fallback = '/'): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback
  return value
}
