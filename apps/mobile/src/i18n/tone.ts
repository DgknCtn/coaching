import { useAuth } from '@/auth/session'

// HİTAP (mobile-app-plan §13): öğretmen ve veliye "siz", öğrenciye "sen".
// Ortak ekranlar (bildirimler, hesap, hata durumları) role göre seçer:
//   const t = useTone(); t('Tekrar deneyin.', 'Tekrar dene.')
export type Tone = 'siz' | 'sen'

export function toneFor(area: string | null | undefined): Tone {
  return area === 'student' ? 'sen' : 'siz'
}

export function useTone() {
  const { state } = useAuth()
  const area = state.status === 'signedIn' && state.access?.kind === 'ok' ? state.access.area : null
  const tone = toneFor(area)
  return (siz: string, sen: string) => (tone === 'sen' ? sen : siz)
}
