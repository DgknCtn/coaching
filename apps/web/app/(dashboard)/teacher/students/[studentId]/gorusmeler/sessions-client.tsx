'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Clock, Settings2, TriangleAlert, Users, Wallet } from 'lucide-react'
import { formatKurus } from '@/lib/billing/pricing'
import { formatMinutes, parseLiraToKurus } from '@/lib/finance'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Section } from '@/components/shared/section'
import { EmptyState } from '@/components/shared/empty-state'
import { MetricTiles } from '@/components/shared/metric-tiles'
import { WeekSessions, type AddSessionTarget, type SessionMoney, type WeekServiceInfo } from '@/components/sessions/week-sessions'
import { MonthSessions } from '@/components/sessions/month-sessions'
import type { MonthColumnKind, MonthWeekRow } from '@/lib/month-sessions'
import {
  formatServiceAxes,
  formatServiceSchedule,
  formatSessionTime,
} from '@/lib/service-structure'
import { monthSummaryLine, type MonthSummary } from '@/lib/session-state'
import { ServiceStructureDrawer, type DrawerStudent } from './service-structure-drawer'
import { resolvePaymentNoticeAction } from './actions'
import type { FinanceModelInfo, ServiceRow, SessionRow } from './types'

export type { ServiceRow, SessionRow } from './types'
export type { MonthSummary } from '@/lib/session-state'

export interface SeasonSummary {
  birebirDersCount: number
  birebirDersMinutes: number
  grupDersCount: number
  grupDersMinutes: number
  koclukCount: number
  koclukMinutes: number
  totalCount: number
  totalMinutes: number
  /** null = finans tablolarını görme yetkisi yok (066: yalnız 'owner'). */
  accruedKurus: number | null
  collectedKurus: number | null
  balanceKurus: number | null
}

export interface ArchiveMonth {
  month: string
  label: string
  /** M1.0-05: arşivden geçmiş bir aya atlamak için — o ayın GÖRÜNÜMÜ açılır. */
  monthParam: string
  planned: number
  done: number
  missed: number
}

/**
 * M1.0-05 — görünüm iki moddan biri: AY (varsayılan) ya da HAFTA (bir
 * satırın "Bu haftaya git" bağlantısından gelinen, tam donanımlı
 * işlem ekranı). İki mod aynı anda açık OLAMAZ — sayfa hangi mod
 * olduğuna `?hafta=`/`?ay=` parametresine bakarak sunucuda karar verir.
 */
export type SessionsView =
  | {
      mode: 'week'
      week: { title: string; prevHref: string; nextHref: string; currentHref: string; isCurrent: boolean }
      /** T04-04: tek kompakt özet — eskiden ayrı "Bu hafta"/"Yapıldı"/"Durum bekliyor" kartlarıydı. */
      weekStats: { done: number; total: number; awaiting: number }
      /** "Salı 18:00 Birebir Ders 60 dk · Cuma ..." — plan yoksa null. */
      nextWeekPreview: string | null
    }
  | {
      mode: 'month'
      month: { key: string; title: string; prevHref: string; nextHref: string; currentHref: string; isCurrent: boolean }
      weekRows: MonthWeekRow[]
      columns: MonthColumnKind[]
      academicWeekLabelByWeekKey: Record<string, string | null>
      hasAnyService: boolean
    }

/**
 * Ders & Görüşmeler — öğrenci sayfasının etkileşim katmanı (M1.0-02).
 *
 * Üstte Hizmet Yapısı ÖZETİ (vaat), ortada HAFTA (gerçekleşen), altta ay
 * arşivi ve sezon özeti. Para toplamı burada yapılmaz; Finans ekranına
 * bağlantı verilir.
 */
export function SessionsClient({
  studentId,
  student,
  services,
  serviceInfo,
  sessions,
  groups,
  view,
  monthSummary,
  archive,
  mainContactId,
  nextContactAt,
  nowIso,
  finance,
  unpricedIds,
  financeMismatchIds,
  quickCollectIds,
  money,
  financeHref,
  paymentNotice,
  season,
}: {
  studentId: string
  student: DrawerStudent
  services: ServiceRow[]
  serviceInfo: Record<string, WeekServiceInfo>
  sessions: SessionRow[]
  groups: { id: string; name: string }[]
  view: SessionsView
  monthSummary: MonthSummary
  archive: ArchiveMonth[]
  mainContactId: string | null
  nextContactAt: string | null
  nowIso: string
  finance: FinanceModelInfo | null
  unpricedIds: string[]
  /** FİN-01: öğrenci "Ders Başı + Ders sonrası" finans modelindeyken "Takip dışı" kalan hizmetler. */
  financeMismatchIds: string[]
  quickCollectIds: string[]
  money: Record<string, SessionMoney>
  financeHref: string | null
  paymentNotice: { id: string; note: string | null; createdAt: string } | null
  season: SeasonSummary | null
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [structureOpen, setStructureOpen] = useState(false)

  const active = services.filter((s) => s.status === 'active')
  // Oturum / ek ders ekleme hedefi — haftalık ve aylık görünüm AYNI nesneyi
  // kullanır (EK-06). Yalnız aktif, birebir hizmetler: grup oturumu ortak kayıttır.
  const addSession: AddSessionTarget = {
    studentId,
    services: active
      .filter((s) => s.participation === 'birebir')
      .map((s) => serviceInfo[s.id])
      .filter(Boolean),
  }

  function run(action: () => Promise<{ error?: string; success?: boolean }>, ok: string) {
    startTransition(async () => {
      const result = await action()
      if (result?.error) {
        toast.error(result.error)
        return
      }
      toast.success(ok)
      router.refresh()
    })
  }

  // M1.0-05: varsayılan görünüm artık AY — bir satırın kendi haftasına
  // dair tüm ayrıntı (reschedule, telafi kararı, iptal) hâlâ HAFTA
  // modunda (WeekSessions, değişmedi) kalıyor; her ay satırının "Bu
  // haftaya git" bağlantısı oraya gider. Büyük "Oturumlar x/y" kartı ve
  // "Gelecek hafta" satırı AY modunda YOK (PDF: "kaldırılabilir" —
  // ay zaten tüm haftaları gösterdiği için ikisi de ölü bilgi
  // olurdu); HAFTA modunda (tek haftaya odaklanıldığında) ikisi de
  // hâlâ anlamlı, bu yüzden o moddan kaldırılmadı.
  const weekPercent =
    view.mode === 'week' && view.weekStats.total > 0
      ? Math.round((view.weekStats.done / view.weekStats.total) * 100)
      : 0

  return (
    <div className="space-y-6">
      {view.mode === 'week' ? (
        <>
          {/* ---------------- Hafta (§4) — artık EN ÜSTTE ---------------- */}
          <WeekSessions
            rows={sessions}
            services={serviceInfo}
            weekTitle={view.week.title}
            prevHref={view.week.prevHref}
            nextHref={view.week.nextHref}
            currentHref={view.week.currentHref}
            isCurrentWeek={view.week.isCurrent}
            nowIso={nowIso}
            showStudent={false}
            unpricedIds={unpricedIds}
            quickCollectIds={quickCollectIds}
            money={money}
            financeDetail={financeHref !== null}
            summary={
              <span className="inline-flex flex-wrap items-center gap-x-2">
                {monthSummaryLine(monthSummary)}
                {financeHref && (
                  <Link href={financeHref} className="inline-flex items-center gap-1 underline-offset-2 hover:underline">
                    <Wallet className="size-3" />
                    Finans detayı
                  </Link>
                )}
              </span>
            }
            addSession={addSession}
            studentName={student.name}
            emptyHint={
              active.some((s) => s.cadence === 'esnek')
                ? 'Esnek ritimli hizmetin oturumlarını "Oturum ekle" ile girin.'
                : undefined
            }
          />

          {/* ---------------- Kompakt oturum özeti (T04-04) ---------------- */}
          <MetricTiles
            className="max-w-xs grid-cols-1 sm:grid-cols-1 md:grid-cols-1 lg:grid-cols-1 xl:grid-cols-1"
            metrics={[
              {
                label: 'Oturumlar',
                value: `${view.weekStats.done}/${view.weekStats.total}`,
                progress: weekPercent,
                tone:
                  view.weekStats.awaiting > 0
                    ? 'warning'
                    : view.weekStats.done === view.weekStats.total && view.weekStats.total > 0
                      ? 'success'
                      : 'default',
                hint: view.weekStats.awaiting > 0 ? `${view.weekStats.awaiting} sonuç bekliyor` : 'yapıldı',
              },
            ]}
          />

          {/* ---------------- Gelecek hafta özeti (EKLE) ---------------- */}
          {view.nextWeekPreview && (
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Gelecek hafta:</span> {view.nextWeekPreview}
            </p>
          )}
        </>
      ) : (
        /* ---------------- Ay (M1.0-05) — varsayılan görünüm ---------------- */
        <MonthSessions
          // EK-06: aylık ekrandan da aynı ekleme formu; "Bu haftaya git" şart değil.
          addSession={addSession}
          monthKey={view.month.key}
          weeks={view.weekRows}
          columns={view.columns}
          sessions={sessions}
          monthTitle={view.month.title}
          prevHref={view.month.prevHref}
          nextHref={view.month.nextHref}
          currentHref={view.month.currentHref}
          isCurrentMonth={view.month.isCurrent}
          nowIso={nowIso}
          unpricedIds={unpricedIds}
          quickCollectIds={quickCollectIds}
          money={money}
          academicWeekLabelByWeekKey={view.academicWeekLabelByWeekKey}
          hasAnyService={view.hasAnyService}
          summary={
            <span className="inline-flex flex-wrap items-center gap-x-2">
              {monthSummaryLine(monthSummary)}
              {financeHref && (
                <Link href={financeHref} className="inline-flex items-center gap-1 underline-offset-2 hover:underline">
                  <Wallet className="size-3" />
                  Finans detayı
                </Link>
              )}
            </span>
          }
        />
      )}

      {/* VELİ BİLDİRİMİ (§8) — para kaydı değil; tutar girilirse tahsilat doğar. */}
      {paymentNotice && (
        <PaymentNoticeCard
          notice={paymentNotice}
          disabled={isPending}
          onResolve={(status, amountKurus) =>
            run(
              () => resolvePaymentNoticeAction(studentId, paymentNotice.id, status, amountKurus),
              status === 'confirmed' ? 'Bildirim onaylandı.' : 'Bildirim reddedildi.'
            )
          }
        />
      )}

      {/* ---------------- Hizmet Yapısı · KOMPAKT özet (T04-04) ---------------- */}
      <Section
        title="Hizmet Yapısı"
        description="Bu öğrenciyle çalışma düzeni."
        variant="card"
        contentClassName="p-4"
        action={
          <Button size="sm" variant="outline" onClick={() => setStructureOpen(true)}>
            <Settings2 className="size-4" />
            Düzenle
          </Button>
        }
      >
        {active.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Aktif hizmet yok"
            description="Öğrencinin ders ve koçluk düzenini tanımlayın. Haftalık Akış bu düzenden beslenir."
            action={{ label: 'Hizmet Ekle', onClick: () => setStructureOpen(true) }}
          />
        ) : (
          // Eskiden her hizmet bordured bir kart-içi-kart grid'indeydi
          // (sm:grid-cols-2) ve finans ilişkisi + birim detayı da
          // satırda duruyordu — sayfanın en üstünde ciddi yer
          // kaplıyordu. Detay zaten ayrı bir çekmecede (Düzenle); bu
          // özet yalnız "kiminle, ne zaman" sorusuna tek satırda
          // cevap verir.
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
            {active.map((service) => (
              <li key={service.id} className="inline-flex items-center gap-1.5 text-muted-foreground">
                <span className="font-medium text-foreground">{formatServiceAxes(service)}</span>
                {service.groupName && <span>· {service.groupName}</span>}
                <span>· {formatServiceSchedule(service)}</span>
                {service.id === mainContactId && <Badge variant="info">Ana temas</Badge>}
                {financeMismatchIds.includes(service.id) && (
                  // FİN-01: öğrencinin finans modeli "Ders Başı + Ders
                  // sonrası" iken bu hizmet "Takip dışı" kaldığı için
                  // hızlı tahsilat (Yapıldı + Tahsil Edildi) BU HİZMETTE
                  // çalışmayacak. Eskiden bu çelişki tamamen sessizdi —
                  // buton sessizce çıkmıyordu, kullanıcı sebebini hiç
                  // göremiyordu (bkz. load.ts financeLinkMismatchServiceIds).
                  // Tıklanabilir: "Düzenle" çekmecesini açar, aynı
                  // Section'ın üst köşesindeki butonla aynı hedefe gider.
                  <button
                    type="button"
                    onClick={() => setStructureOpen(true)}
                    title="Ders başı hızlı tahsilat bu hizmette çalışmayacak. Düzenlemek için tıklayın."
                  >
                    <Badge variant="warning" className="gap-1">
                      <TriangleAlert className="size-3" />
                      Takip dışı
                    </Badge>
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {nextContactAt && (
          <p className="mt-2 text-xs text-muted-foreground">Sıradaki temas: {formatSessionTime(nextContactAt)}</p>
        )}
      </Section>

      <ServiceStructureDrawer
        open={structureOpen}
        onOpenChange={setStructureOpen}
        student={student}
        services={services}
        groups={groups}
        mainContactId={mainContactId}
        finance={finance}
      />

      {/* ---------------- Geçmiş aylar ---------------- */}
      {archive.length > 0 && (
        <Section title="Geçmiş Aylar" description="Aylık hizmet kayıtları silinmez; arşivlenir." variant="card">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="px-3 py-2 text-left font-medium">Ay</th>
                  <th className="px-3 py-2 text-right font-medium">Planlanan</th>
                  <th className="px-3 py-2 text-right font-medium">Yapılan</th>
                  <th className="px-3 py-2 text-right font-medium">Yapılmadı</th>
                </tr>
              </thead>
              <tbody>
                {archive.map((m) => (
                  <tr key={m.month} className="border-b border-border last:border-0">
                    <td className="px-3 py-2">
                      <Link href={`?ay=${m.monthParam}`} className="hover:underline">
                        {m.label}
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{m.planned}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{m.done}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{m.missed || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      {/* ---------------- Sezon özeti (§9 R7) ---------------- */}
      {season && season.totalCount > 0 && (
        <Section
          title="Sezon Özeti"
          description="Aktif eğitim döneminde gerçekleşen hizmetlerin toplamı."
          variant="card"
          contentClassName="p-4"
        >
          <MetricTiles
            className={season.accruedKurus !== null ? 'xl:grid-cols-4' : 'xl:grid-cols-2'}
            metrics={[
              { label: 'Toplam temas', value: season.totalCount, icon: Users },
              { label: 'Toplam süre', value: formatMinutes(season.totalMinutes), icon: Clock },
              ...(season.accruedKurus !== null
                ? [
                    { label: 'Toplam tahakkuk', value: formatKurus(season.accruedKurus), icon: Wallet },
                    {
                      label: 'Tahsil edilen',
                      value: formatKurus(season.collectedKurus ?? 0),
                      icon: Wallet,
                      tone: (season.balanceKurus ?? 0) > 0 ? ('warning' as const) : ('success' as const),
                      hint:
                        (season.balanceKurus ?? 0) > 0
                          ? `${formatKurus(season.balanceKurus ?? 0)} kaldı`
                          : (season.balanceKurus ?? 0) < 0
                            ? `${formatKurus(-(season.balanceKurus ?? 0))} alacaklı`
                            : undefined,
                    },
                  ]
                : []),
            ]}
          />
          <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-3">
            <SeasonStat label="Birebir ders" count={season.birebirDersCount} minutes={season.birebirDersMinutes} unit="oturum" />
            <SeasonStat label="Grup dersi" count={season.grupDersCount} minutes={season.grupDersMinutes} unit="oturum" />
            <SeasonStat label="Koçluk" count={season.koclukCount} minutes={season.koclukMinutes} unit="görüşme" />
          </dl>
        </Section>
      )}
    </div>
  )
}

/**
 * Velinin bekleyen ödeme bildirimi.
 *
 * TUTAR ALANI BOŞ BAŞLAR VE ZORUNLU DEĞİL: buraya yazılan sayı
 * öğretmenin kendi beyanı ve yazıldığı anda tahsilat satırı doğuruyor.
 */
function PaymentNoticeCard({
  notice,
  disabled,
  onResolve,
}: {
  notice: { id: string; note: string | null; createdAt: string }
  disabled?: boolean
  onResolve: (status: 'confirmed' | 'rejected', amountKurus: number | null) => void
}) {
  const [amount, setAmount] = useState('')

  return (
    <div className="rounded-lg border border-info-border bg-info-subtle p-3 text-sm">
      <p className="font-medium text-info-foreground">Veli bu ay için ödeme yaptığını bildirdi.</p>
      {notice.note && <p className="mt-1 text-info-foreground/90">&ldquo;{notice.note}&rdquo;</p>}
      <p className="mt-1 text-xs text-muted-foreground">{formatSessionTime(notice.createdAt)}</p>

      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div className="w-40">
          <Label htmlFor="noticeAmount" className="text-xs">
            Tahsil edilen tutar <span className="text-muted-foreground">(isteğe bağlı)</span>
          </Label>
          <Input
            id="noticeAmount"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Örn. 12000"
          />
        </div>
        <Button
          size="sm"
          disabled={disabled}
          onClick={() => {
            const kurus = amount.trim() === '' ? null : parseLiraToKurus(amount)
            if (amount.trim() !== '' && kurus === null) {
              toast.error('Geçerli bir tutar girin.')
              return
            }
            onResolve('confirmed', kurus)
          }}
        >
          Onayla
        </Button>
        <Button size="sm" variant="ghost" disabled={disabled} onClick={() => onResolve('rejected', null)}>
          Reddet
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Tutar girilirse Finans ekranına tahsilat olarak işlenir. Boş bırakılırsa yalnız bildirim kapanır.
      </p>
    </div>
  )
}

/** Sezon özetinin tek göstergesi — sayı ve süre birlikte. */
function SeasonStat({
  label,
  count,
  minutes,
  unit,
}: {
  label: string
  count: number
  minutes: number
  unit: string
}) {
  return (
    <div className="rounded-md border border-border px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium tabular-nums">
        {count} {unit}
        {count > 0 && <span className="font-normal text-muted-foreground"> · {formatMinutes(minutes)}</span>}
      </dd>
    </div>
  )
}
