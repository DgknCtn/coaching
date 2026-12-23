'use client'

import Link from 'next/link'
import { GraduationCap, Target } from 'lucide-react'
import { countdown, humanCountdown, nextExam, type NextExam } from '@iz/shared/exam-dates'
import { cn } from '@/lib/utils'

// SINAV GERİ SAYIMI VE PLAN ROZETİ.
//
// ============================================================
// NEDEN AYRI DOSYA
//
// Bu rozetler artık İKİ yerde görünüyor: öğretmen kabuğunun üst barında
// ve öğrenci çalışma masasında BAŞLIK HİZASINDA. R7/02 ikincisini şart
// koşuyor — *"Üstteki LGS / YKS / Sınırsız bilgi şeridi dikey alan
// tüketiyor; öğrenci başlığı hizasına alınmalı."*
//
// Kopyalansalardı iki ekran bir gün farklı eşiklerle farklı renkler
// gösterirdi; geri sayımın "son 30 gün kırmızı" kuralı iki yerde ayrı
// ayrı yazılırdı.
//
// ============================================================
// NEDEN İSTEMCİDE HESAPLANIYOR
//
// Geri sayım sunucuda render edilemez: sayfa önbelleğe alındığı anda
// donar ve kullanıcı saatlerce eskimiş bir rakama bakar. Sunucudan
// yalnız BİTİŞ ANI geliyor; kalan süre burada, tarayıcının saatiyle.
//
// HİDRASYON: ilk render'da hiçbir sayı basılmaz — sunucunun ürettiği
// HTML ile istemcinin ilk render'ı aynı olmak zorunda ve "kalan süre"
// tanımı gereği ikisinde farklı.
// ============================================================

export interface LicenseBadgeProps {
  /**
   * Deneme ya da lisans bitiş anı (ISO). Yoksa süre rozeti çizilmez —
   * sınırsız çalışma alanında dolmayan bir sayaç göstermek, olmayan bir
   * son tarihi varmış gibi gösterir.
   */
  licenseEndsAt?: string | null
  /** 'trial' → "Deneme", 'licensed' → "Lisans" (Revize R5). */
  licenseKind?: 'trial' | 'licensed'
  /** Rozet tıklanınca gidilecek yer. Verilmezse rozet bağlantı değil. */
  licenseHref?: string
  /** Bitiş tarihi OLMADIĞINDA yazacak metin ("Sınırsız" gibi). */
  licenseFallbackLabel?: string | null
}

function ExamSegment({ exam, now, compact }: { exam: NextExam; now: Date; compact?: boolean }) {
  const c = countdown(exam.date, now)
  const Icon = exam.id === 'lgs' ? Target : GraduationCap
  // Son 30 gün vurgulanır: bu eşikte geri sayım bir bilgi olmaktan çıkıp
  // günlük planlamayı belirleyen şeye dönüşür.
  const urgent = !c.passed && c.days <= 30
  const date = exam.date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <span
      title={`${exam.fullName} · ${date}${exam.estimated ? ' (tahmini tarih)' : ''}`}
      className={cn('flex shrink-0 items-center gap-1.5', compact ? 'px-2 py-0.5' : 'px-2 py-1 sm:px-3', urgent && 'bg-warning-subtle text-warning-foreground')}
    >
      <Icon className={cn('size-3.5 shrink-0', !urgent && 'text-muted-foreground')} aria-hidden />
      <span className={cn('text-xs font-medium tracking-wide', !urgent && 'text-muted-foreground')}>{exam.label}</span>
      <span className="text-xs font-semibold tabular-nums">
        {/* "~" tahmini tarihi işaretler: kesin olmayanı kesin göstermek,
            geri sayımı hiç göstermemekten kötüdür. */}
        {exam.estimated && '~'}
        {humanCountdown(c)}
      </span>
    </span>
  )
}

export function ExamBadges({
  now,
  licenseEndsAt,
  licenseKind = 'trial',
  licenseHref,
  licenseFallbackLabel,
  compact,
}: LicenseBadgeProps & {
  /** Tarayıcı saati. null ise (ilk render) hiçbir sayı basılmaz. */
  now: Date | null
  /** Başlık hizasında kullanılan daha dar hâl. */
  compact?: boolean
}) {
  if (!now) return null

  const lgs = nextExam('lgs', now)
  const yks = nextExam('yks', now)
  const license = licenseEndsAt ? countdown(new Date(licenseEndsAt), now) : null
  // Revize R5: son 2 gün kırmızı, 7 gün ve altı sarı.
  const tone = !license ? 'neutral' : license.passed || license.days <= 2 ? 'danger' : license.days <= 7 ? 'warning' : 'ok'

  const licenseBadge = (license || licenseFallbackLabel) && (
    <span
      className={cn(
        'flex items-center gap-1.5 rounded-full border text-xs shadow-xs',
        compact ? 'px-2 py-0.5' : 'px-2 py-1 sm:px-3',
        tone === 'danger'
          ? 'border-destructive-border bg-destructive-subtle text-destructive-foreground'
          : tone === 'warning'
            ? 'border-warning-border bg-warning-subtle text-warning-foreground'
            : 'bg-card'
      )}
      title={licenseHref ? 'Plan ve ödeme: Ayarlar' : undefined}
    >
      {/* Durum noktası: rengi tek başına anlam taşımasın diye yanında yazı da var. */}
      <span
        aria-hidden
        className={cn(
          'size-1.5 shrink-0 rounded-full',
          tone === 'danger' ? 'bg-destructive' : tone === 'warning' ? 'bg-warning-foreground' : tone === 'ok' ? 'bg-success-foreground' : 'bg-muted-foreground'
        )}
      />
      {license ? (
        <>
          <span className={cn('font-medium', tone === 'ok' && 'text-muted-foreground')}>{licenseKind === 'trial' ? 'Deneme' : 'Lisans'}</span>
          {/* DAKİKA SON GÜNLERDE: kalan süre saate indiğinde asıl bilgi
              dakikadır — "1 gün" yazan bir rozet, üç saat sonra kapanacak
              bir alanı sakinmiş gibi gösterir. */}
          <span className="font-semibold tabular-nums">{humanCountdown(license, true)}</span>
          {licenseHref && tone !== 'ok' && <span className="font-medium underline underline-offset-2">Uzat</span>}
        </>
      ) : (
        <span className="font-medium text-muted-foreground">{licenseFallbackLabel}</span>
      )}
    </span>
  )

  return (
    <>
      {(lgs || yks) && (
        // Sınavlar tek kapsülde: iki ayrı rozet aynı soruyu ("sınava ne
        // kadar var?") iki kez soruyormuş gibi duruyordu.
        <span className="flex shrink-0 items-center divide-x overflow-hidden rounded-full border bg-card shadow-xs" aria-label="Sınavlara kalan süre">
          {lgs && <ExamSegment exam={lgs} now={now} compact={compact} />}
          {yks && <ExamSegment exam={yks} now={now} compact={compact} />}
        </span>
      )}
      {licenseBadge &&
        (licenseHref ? (
          <Link href={licenseHref} className="shrink-0 rounded-full transition-opacity hover:opacity-85">
            {licenseBadge}
          </Link>
        ) : (
          <span className="shrink-0">{licenseBadge}</span>
        ))}
    </>
  )
}
