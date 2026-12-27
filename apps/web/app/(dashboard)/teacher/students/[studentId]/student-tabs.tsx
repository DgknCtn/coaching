'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { cn } from '@/lib/utils'
import { LinkTabs } from '@/components/shared/link-tabs'
import { activeStudentTab, studentTabs } from '@/components/nav-config'
import {
  LAST_STUDENT_COOKIE,
  LAST_STUDENT_MAX_AGE_SECONDS,
} from '@/lib/last-student'

/**
 * Öğrenci çalışma masasının sekme şeridi.
 *
 * NEDEN CLIENT: aktif sekme pathname ve sorgu dizesinden türetiliyor;
 * layout bir server component olduğu için ikisini de okuyamıyor.
 * Sekmelerin KENDİSİ yine de gerçek birer bağlantı (LinkTabs) —
 * paylaşılabilir, yer imlenebilir ve geri tuşuyla gezilebilir kalıyorlar;
 * client olan yalnız "hangisi aktif" kararı.
 *
 * SEKME LİSTESİ TEK KAYNAKTAN: studentTabs (components/nav-config.ts) dört
 * başlığı ve altlarındaki ekranları üretir. Üst satır başlığı, alt satır
 * seçili başlığın ekranlarını gösterir; açılır menü yok, her ekran görünür.
 */
export function StudentTabs({ studentId }: { studentId: string }) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const tabs = studentTabs(studentId)
  const base = `/teacher/students/${studentId}`

  // SON ÇALIŞILAN ÖĞRENCİ (bkz. lib/last-student.ts): menüden bir ekran
  // seçildiğinde öğrenci listesinin atlanabilmesi için. Çerez burada
  // yazılıyor çünkü layout'lar Next 15'te çerez yazamaz; değer bir
  // tercih olduğundan httpOnly olması da gerekmiyor.
  useEffect(() => {
    document.cookie = `${LAST_STUDENT_COOKIE}=${studentId}; path=/; max-age=${LAST_STUDENT_MAX_AGE_SECONDS}; SameSite=Lax`
  }, [studentId])

  // Aktif sekme kuralı nav-config.ts'te (activeStudentTab): saf ve test
  // edilebilir olsun diye. Burada yalnız adres çubuğu okunuyor.
  const sekme = searchParams.get('sekme')
  const activeKey = activeStudentTab(tabs, pathname, sekme, base)
  const screens = tabs.find((t) => t.key === activeKey)?.items ?? []
  const activeScreen = activeStudentTab(screens, pathname, sekme, base)

  // DAR EKRANDA AKTİF SEKME GÖRÜNÜR (İnceleme raporu F3): şerit yatay
  // kayıyor; "Sınavlar"dayken şerit başta kalırsa öğretmen nerede
  // olduğunu göremiyordu. `nearest`: sayfa dikeyde kıpırdamaz, sekme
  // zaten görünüyorsa şerit de kıpırdamaz.
  const stripRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    for (const el of stripRef.current?.querySelectorAll('[data-active]') ?? []) el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeKey, activeScreen])

  return (
    <div ref={stripRef}>
      <LinkTabs
        tabs={tabs.map(({ key, label, href }) => ({ key, label, href }))}
        activeKey={activeKey}
        ariaLabel="Öğrenci sayfası başlıkları"
        className="px-6 md:px-8 xl:px-3"
      />
      {screens.length > 0 && (
        <nav aria-label="Öğrenci ekranları" className="flex gap-1 overflow-x-auto px-6 py-1.5 md:px-8 xl:px-3">
          {screens.map((s) => (
            <Link
              key={s.key}
              href={s.href!}
              aria-current={s.key === activeScreen ? 'page' : undefined}
              data-active={s.key === activeScreen || undefined}
              className={cn(
                'shrink-0 rounded-full px-3 py-1.5 text-sm transition-colors max-sm:py-2.5',
                s.key === activeScreen ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {s.label}
            </Link>
          ))}
        </nav>
      )}
    </div>
  )
}
