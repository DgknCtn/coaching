import type { PurchaseState } from '@iz/shared/license-packages'

const STORE = {
  app_store: { name: 'App Store', url: 'https://apps.apple.com/account/subscriptions' },
  play_store: { name: 'Google Play', url: 'https://play.google.com/store/account/subscriptions' },
} as const

// UYGULAMADAN ALINAN PLAN: yenilenirken web'den satılmaz (çift ödeme olur).
export function StorePlanCard({ store }: { store: NonNullable<PurchaseState['store']> }) {
  const s = STORE[store.store]
  const date = new Date(store.expiresAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <div className="rounded-lg border bg-card p-6">
      <p className="text-sm font-medium">
        {store.studentLimit} öğrencilik {store.months === 12 ? 'yıllık' : 'aylık'} planınız {s.name} üzerinden sürüyor
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        {date} tarihinde kendiliğinden yenilenir. Paketi değiştirmek ya da iptal etmek için {s.name} aboneliklerinizi açın.
      </p>
      <a
        href={s.url}
        target="_blank"
        rel="noreferrer"
        className="mt-2 inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4"
      >
        {s.name} aboneliklerim
      </a>
    </div>
  )
}
