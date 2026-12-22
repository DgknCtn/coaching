'use client'

import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ActionDialog } from '@/components/admin/action-dialog'
import { setPartnerDiscountAction, updatePartnerAction } from './actions'
import { formatPercent } from '@/lib/format'

// İki oran aynı hücreyle düzenlenir: partnerin komisyonu ve koça verilen
// ilk ödeme indirimi (180). İndirim en fazla %50.
const KIND = {
  commission: { title: 'Komisyon oranını değiştir', noun: 'komisyon oranını', max: 100,
    description: 'Yalnız bundan sonraki ödemeleri etkiler; hak edilmiş komisyonlar eski oranla kalır.' },
  discount: { title: 'Koç indirimini değiştir', noun: 'koç indirimini', max: 50,
    description: 'Bu partnerin koduyla gelen koçların İLK ödemesine uygulanır. Açılmış siparişleri etkilemez.' },
} as const

/**
 * Komisyon oranını düzenler.
 *
 * GEÇMİŞE ETKİ ETMEZ ve bu ekranda yazıyor: hakediş satırları o anki
 * oranı kendi içinde saklıyor (partner_commissions.commission_rate), bu
 * yüzden oranı düşürmek çoktan hak edilmiş bir komisyonu geri almaz.
 *
 * GEREKÇELİ (129): oran para demek; değişiklik önce → sonra ve gerekçeyle
 * yönetim kaydına girer. Satır içi düzenleme bu yüzden diyaloğa taşındı.
 */
export function CommissionRateCell({
  partnerId,
  partnerName,
  rate,
  kind = 'commission',
}: {
  partnerId: string
  partnerName: string
  /** 0-1 arası oran; ekranda yüzdeye çevriliyor. */
  rate: number
  kind?: keyof typeof KIND
}) {
  const k = KIND[kind]
  const current = Math.round(rate * 1000) / 10
  const [value, setValue] = useState(String(current))
  const parsed = Number(value)
  const valid = value.trim() !== '' && Number.isFinite(parsed) && parsed >= 0 && parsed <= k.max

  return (
    <span className="flex items-center justify-end gap-0.5">
      <span className="tabular-nums">{formatPercent(current)}</span>
      <ActionDialog
        triggerLabel="Düzenle"
        trigger={
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={`${partnerName} ${k.noun} düzenle`}
          >
            <Pencil className="size-3.5" />
          </Button>
        }
        title={k.title}
        description={k.description}
        submitLabel="Kaydet"
        successMessage={`${partnerName} ${k.noun} ${formatPercent(parsed)} olarak güncellendi.`}
        preview={
          valid ? (
            <p>
              Oran: <span className="text-muted-foreground">{formatPercent(current)}</span> →{' '}
              <span className="font-medium">{formatPercent(parsed)}</span>
            </p>
          ) : (
            <p className="text-muted-foreground">0 ile {k.max} arasında bir yüzde girin.</p>
          )
        }
        onOpenChange={(open) => open && setValue(String(current))}
        onSubmit={(reason) =>
          !valid
            ? Promise.resolve({ error: `Oran 0 ile ${k.max} arasında bir yüzde olmalı.` })
            : kind === 'discount'
              ? setPartnerDiscountAction({ partnerId, discountPercent: parsed, reason })
              : updatePartnerAction({ partnerId, commissionPercent: parsed, reason })
        }
      >
        <div className="space-y-1.5">
          <Label htmlFor={`${kind}-${partnerId}`}>Yeni oran (%)</Label>
          <Input
            id={`${kind}-${partnerId}`}
            type="number"
            min={0}
            max={k.max}
            step={0.5}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="max-w-28"
          />
        </div>
      </ActionDialog>
    </span>
  )
}
