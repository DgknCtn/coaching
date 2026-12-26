import { MOBILE_CONFIG, mobilePurchaseKeys, mobileSignupOpen } from '@/lib/mobile-config'
import { json } from '@/lib/mobile-api'

// Oturumsuz, kişisel veri içermeyen sürüm bilgisi. Uygulama açılışta okur.
export const dynamic = 'force-dynamic'

export function GET() {
  return json({ ...MOBILE_CONFIG, signup: mobileSignupOpen(), purchase: mobilePurchaseKeys() })
}
