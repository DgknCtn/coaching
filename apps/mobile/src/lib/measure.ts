import { api } from './api'
import type { OnboardingRole } from './onboarding'

/**
 * Kimliksiz sayaç (docs/mobil-ux-plan.md §13): web ile aynı uç (/api/m).
 * Yalnız sabit bir ad gider; kullanıcı, cihaz ya da oturum bilgisi gitmez.
 * Özet: yönetimde Pazarlama sayfası, "CTA tıklamaları".
 */
export function measureDemo(role: OnboardingRole, step: 'basla' | 'gec' | 'bitti') {
  if (__DEV__) return
  void api('/api/m', { body: { event: 'feature_cta_click', cta: `mobil-${role}-${step}` } })
}
