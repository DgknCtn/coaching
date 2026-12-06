import type { Metadata } from 'next'
import { LegalShell } from '@/components/marketing/legal-shell'
import { Button } from '@/components/ui/button'
import { BRAND } from '@/lib/brand'
import { unsubscribeParentWeeklyAction } from './actions'

// VELİ HAFTALIK ÖZETİNİ KAPATMA (182). Oturumsuz açılır: bağlantı
// e-postadan gelir. Açılış bir şey DEĞİŞTİRMEZ — e-posta istemcilerinin
// bağlantı önizlemesi aboneliği kapatmasın diye işlem düğmeyle yapılır.

export const metadata: Metadata = {
  title: 'Haftalık özeti kapat',
  robots: { index: false, follow: false },
}

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ p?: string; t?: string; durum?: string }>
}) {
  const { p, t, durum } = await searchParams

  return (
    <LegalShell title="Haftalık özet e-postası" updatedAt="6 Aralık 2026">
      {durum === 'tamam' ? (
        <p>Haftalık özet e-postası kapatıldı. Çocuğunuzun durumunu {BRAND.name} veli ekranından görmeye devam edebilirsiniz.</p>
      ) : durum === 'gecersiz' ? (
        <p>Bağlantı geçersiz ya da eksik. E-postadaki bağlantının tamamını açtığınızdan emin olun.</p>
      ) : durum === 'hata' ? (
        <p>Şu an kaydedilemedi. Biraz sonra e-postadaki bağlantıyı yeniden deneyin.</p>
      ) : p && t ? (
        <form action={unsubscribeParentWeeklyAction} className="space-y-4">
          <input type="hidden" name="p" value={p} />
          <input type="hidden" name="t" value={t} />
          <p>Her Pazar gelen haftalık özet e-postasını artık almak istemiyorsanız aşağıdaki düğmeye basın.</p>
          <Button type="submit">Haftalık özeti kapat</Button>
        </form>
      ) : (
        <p>Bu sayfa haftalık özet e-postasındaki bağlantıyla açılır.</p>
      )}
    </LegalShell>
  )
}
