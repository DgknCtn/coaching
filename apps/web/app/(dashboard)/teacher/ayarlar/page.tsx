import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, CreditCard, ShieldCheck, History } from 'lucide-react'
import { getTeacherContext } from '@/lib/workspace'
import { licenseState, LICENSE_STATE_LABEL, daysLeft } from '@/lib/plans'
import { PageHeader } from '@/components/shared/page-header'
import { Section } from '@/components/shared/section'
import { Button } from '@/components/ui/button'
import { AccountForm } from './account-form'
import { PasswordForm } from './password-form'
import { ParentContactForm } from './parent-contact-form'
import { loadOwnContact } from '@iz/shared/services/teacher-contact'
import { NotificationToggle } from './notification-toggle'
import { CalendarCard, type CalendarConnectionView } from './calendar-card'
import { calendarConfigured } from '@/lib/google/calendar'
import { createClient } from '@/lib/supabase/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadMfaStatus } from '@/lib/mfa-status'
import { TwoFactorCard } from './guvenlik/two-factor-card'

export const metadata: Metadata = { title: 'Ayarlar' }
export const dynamic = 'force-dynamic'

// AYARLAR (072).
//
// ============================================================
// NEDEN VAR
//
// `/teacher/ayarlar` kök adresi 404 veriyordu: altında yalnız `abonelik`
// ve `veri` sayfaları vardı ve ikisi sol menüde "Plan" ile "Hesap ve Veri"
// olarak AYRI AYRI duruyordu. Hesabıyla ilgili bir şey arayan kullanıcı
// için ortak bir yer yoktu — ad değiştirmek, şifre değiştirmek ve plana
// bakmak üç farklı zihinsel adresti; ilk ikisinin adresi ise hiç yoktu.
//
// BİLDİRİMLER (131): uygulama artık hatırlatma e-postası gönderiyor
// (lib/email.ts). Tercih yalnız GERÇEKTEN gönderilen iletiyi kapatır;
// henüz var olmayan bildirim türleri için düğme konmaz — hiçbir şeyi
// değiştirmeyen düğme, kullanıcıya kapattığını sandığı şeyi gizler.
// ============================================================

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ takvim?: string }>
}) {
  const { profile, workspace, workspaceId, role, usage } = await getTeacherContext()
  const { takvim } = await searchParams

  const state = usage ? licenseState(usage) : null
  const endsAt =
    state === 'licensed' || state === 'license_expired'
      ? usage?.licenseEndsAt
      : usage?.trialEndsAt
  const left = daysLeft(endsAt ?? null)

  // Tercih ayrı okunuyor: bağlam sorgusunu (her sayfada çalışan) bir
  // sütun için genişletmeye değmez. Okunamazsa bölüm çizilmez — yanlış
  // değeri gösteren bir kutu, yanlış bir tercih kaydettirir.
  // İki aşamalı doğrulama ve öğretmen paneli tercihi (189) ayarların
  // ana sayfasında: "Hesap hareketleri" sayfasının içinde gözden kaçıyordu.
  const mfa = await loadMfaStatus((await createClient()) as unknown as SupabaseClient)

  const { data: notifRow, error: notifError } = await (await createClient())
    .from('profiles')
    .select('email_notifications')
    .eq('id', profile.id)
    .maybeSingle()

  // Tablo yoksa (201 uygulanmadıysa) null döner ve kart çizilmez.
  const parentContact = await loadOwnContact(await createClient(), { workspaceId, profileId: profile.id })

  // Google Takvim (157): yapılandırılmadıysa kart hiç çizilmez.
  const calendarEnabled = calendarConfigured()
  const { data: calRow } = calendarEnabled
    ? await (await createClient())
        .from('calendar_connections')
        .select('google_email, status, calendar_ids, last_synced_at, last_error')
        .eq('workspace_id', workspaceId)
        .eq('profile_id', profile.id)
        .maybeSingle()
    : { data: null }
  const calendarConnection: CalendarConnectionView | null = calRow
    ? {
        googleEmail: (calRow.google_email as string | null) ?? null,
        status: calRow.status as CalendarConnectionView['status'],
        calendarIds: (calRow.calendar_ids as string[]) ?? ['primary'],
        lastSyncedAt: (calRow.last_synced_at as string | null) ?? null,
        lastError: (calRow.last_error as string | null) ?? null,
      }
    : null

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6 md:p-8">
      <PageHeader title="Ayarlar" subtitle="Hesap bilgileri, güvenlik ve plan" />

      <Section title="Hesap bilgileri" variant="card" contentClassName="p-5">
        <AccountForm
          fullName={profile.full_name}
          email={profile.email}
          workspaceName={workspace.name}
          isOwner={role === 'owner'}
        />
      </Section>

      {parentContact && (
        <Section title="Veliler size nasıl ulaşsın?" variant="card" contentClassName="p-5">
          <ParentContactForm phone={parentContact.phone} />
        </Section>
      )}

      {calendarEnabled && (
        <Section title="Google Takvim" variant="card" contentClassName="p-5">
          <CalendarCard connection={calendarConnection} result={takvim ?? null} />
        </Section>
      )}

      <Section title="Şifre" variant="card" contentClassName="p-5">
        <PasswordForm />
      </Section>

      {!notifError && notifRow && (
        <Section title="Bildirimler" variant="card" contentClassName="p-5">
          <NotificationToggle enabled={notifRow.email_notifications !== false} />
        </Section>
      )}

      {/* PLAN BURADA ÖZETLENİR, YÖNETİLMEZ. Satın alma ve sipariş geçmişi
          kendi ekranında duruyor; buradaki tek iş "durumum ne?" sorusunu
          bir satırda yanıtlamak. */}
      <Section title="Plan" variant="card" contentClassName="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium">
              {state ? LICENSE_STATE_LABEL[state] : 'Plan bilgisi okunamadı'}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {left != null
                ? left > 0
                  ? `${left} gün kaldı.`
                  : 'Süresi doldu.'
                : 'Süre sınırı yok.'}
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            render={<Link href="/teacher/ayarlar/abonelik" />}
          >
            <CreditCard className="size-3.5" />
            Planı yönet
            <ArrowRight className="size-3.5" />
          </Button>
        </div>
      </Section>

      {/* HESAP HAREKETLERİ ŞİFRENİN HEMEN ALTINDA duruyor, "Hesap ve
          veri"nin içinde değil. "Hesabıma başkası mı girdi" endişesiyle
          gelen kullanıcı önce şifresine bakar; cevabın onun yanında
          olması gerekir. */}
      <Section title="Güvenlik ve hesap hareketleri" variant="card" contentClassName="space-y-4 p-5">
        <TwoFactorCard factorId={mfa.factorId} skipPanel={mfa.skipPanel} isAdmin={mfa.isAdmin} skipAdmin={mfa.skipAdmin} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 text-sm text-muted-foreground">
            Çalışma alanınıza yapılan giriş ve çıkışlar; IP, konum ve cihaz bilgisiyle.
          </p>
          <Button
            variant="outline"
            size="sm"
            render={<Link href="/teacher/ayarlar/guvenlik" />}
          >
            <History className="size-3.5" />
            Hareketleri gör
            <ArrowRight className="size-3.5" />
          </Button>
        </div>
      </Section>

      <Section title="Hesap ve veri" variant="card" contentClassName="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 text-sm text-muted-foreground">
            Verilerinizin dışa aktarılması ve hesabınızın silinmesi.
          </p>
          <Button variant="outline" size="sm" render={<Link href="/teacher/ayarlar/veri" />}>
            <ShieldCheck className="size-3.5" />
            Veri işlemleri
            <ArrowRight className="size-3.5" />
          </Button>
        </div>
      </Section>
    </div>
  )
}
