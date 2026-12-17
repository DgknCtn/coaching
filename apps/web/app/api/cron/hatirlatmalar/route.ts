import { NextResponse, type NextRequest } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { processStorageCleanup } from '@/lib/storage-cleanup'
import { checkCronAuth } from '@/lib/cron-auth'
import { reminderFor, type Reminder } from '@/lib/reminders'
import { activationEmail, reminderEmail } from '@/lib/email-templates'
import { activationFor, ACTIVATION_WINDOW_DAYS, type Activation } from '@/lib/activation-emails'
import { isWeeklyDay, parentWeeklyEnabled } from '@/lib/parent-weekly'
import { runParentWeekly } from '@/lib/parent-weekly-run'
import { emailConfigured, sendEmail, type SendStatus } from '@/lib/email'
import { calendarConfigured } from '@/lib/google/calendar'
import { syncConnection } from '@/lib/calendar/sync'
import { abandonTokenlessOrders } from '@/lib/billing/abandon'
import { reconcileTokenedOrders } from '@/lib/billing/reconcile'
import { approveMaturedCommissions } from '@/lib/billing/maturity'
import { retrieveCheckoutResult, verifyCheckoutResult, isPaymentSuccessful } from '@/lib/billing/iyzico'

export const dynamic = 'force-dynamic'

// DENEME VE LİSANS HATIRLATMALARI — günde bir (vercel.json, 09:00 TRT).
//
// Karar lib/reminders.ts'te (saf, testli), metin lib/email-templates.ts'te,
// gönderim ve çift gönderim koruması lib/email.ts + email_log'da (131).
//
// ?kuru=1 — HİÇBİR ŞEY GÖNDERMEZ, gidecek iletilerin listesini döner
// (alıcı adresi maskeli). Canlıya ilk kez açarken ve şüphede bu çağrılır.
//
// SINIR: çalışma başına en fazla GUNLUK_TAVAN ileti — Resend ücretsiz
// katmanı günde 100. Aşan kısım ertesi gün gider (tekillik anahtarı
// gönderilmemiş olanı tutmaz).
//
// Bildirimleri kapatan öğretmene (profiles.email_notifications) gitmez.
// Her çalışma cron_runs'a yazılır; Sistem sekmesi oradan gösterir.
// 180 günden eski email_log satırları burada silinir (131'in taahhüdü).

const GUNLUK_TAVAN = 90

function maskEmail(e: string): string {
  const [user, domain] = e.split('@')
  return `${user.slice(0, 2)}***@${domain ?? ''}`
}

export async function GET(request: NextRequest) {
  const auth = checkCronAuth(request)
  if (auth === 'not_configured') {
    console.error('[cron/hatirlatmalar] CRON_SECRET tanımlı değil; uç kapalı.')
    return NextResponse.json({ error: 'not_configured' }, { status: 503 })
  }
  if (auth === 'unauthorized') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const kuru = request.nextUrl.searchParams.get('kuru') === '1'
  const supabase = createServiceClient() as unknown as SupabaseClient
  const startedAt = new Date().toISOString()
  const now = new Date()

  const [wsRes, licRes] = await Promise.all([
    supabase
      .from('workspaces')
      .select('id, plan, status, is_library, trial_ends_at, owner_profile_id, created_at')
      .in('plan', ['trial', 'licensed'])
      .eq('status', 'active')
      .eq('is_library', false),
    supabase.from('workspace_licenses').select('workspace_id, ends_at').eq('status', 'active'),
  ])

  if (wsRes.error || licRes.error) {
    const code = (wsRes.error ?? licRes.error)!.code ?? 'error'
    await supabase.from('cron_runs').insert({
      job: 'hatirlatmalar', started_at: startedAt, finished_at: new Date().toISOString(), ok: false, affected: null, error: code,
    })
    return NextResponse.json({ error: 'query_failed' }, { status: 503 })
  }

  const licenseEnd = new Map(
    ((licRes.data ?? []) as { workspace_id: string; ends_at: string }[]).map((l) => [l.workspace_id, l.ends_at])
  )

  type Ws = { id: string; plan: string; status: string; is_library: boolean; trial_ends_at: string | null; owner_profile_id: string | null; created_at: string }
  const due: { ws: Ws; reminder: Reminder }[] = []
  for (const ws of (wsRes.data ?? []) as Ws[]) {
    const reminder = reminderFor(
      {
        workspaceId: ws.id,
        plan: ws.plan,
        status: ws.status,
        isLibrary: ws.is_library,
        trialEndsAt: ws.trial_ends_at,
        licenseEndsAt: licenseEnd.get(ws.id) ?? null,
      },
      now
    )
    if (reminder && ws.owner_profile_id) due.push({ ws, reminder })
  }

  // AKTİVASYON (S3-4): ilk haftadaki deneme alanları, durumlarına göre.
  // Bugün deneme hatırlatması alacak alan aktivasyon iletisi almaz.
  const reminded = new Set(due.map((d) => d.ws.id))
  const windowStart = new Date(now.getTime() - (ACTIVATION_WINDOW_DAYS + 1) * 86_400_000).toISOString()
  const fresh = ((wsRes.data ?? []) as Ws[]).filter(
    (ws) => ws.plan === 'trial' && ws.owner_profile_id && !reminded.has(ws.id) && ws.created_at >= windowStart
  )
  const activations = await loadActivations(supabase, fresh, now)

  const ownerIds = [...new Set([...due.map((d) => d.ws.owner_profile_id!), ...activations.map((a) => a.ws.owner_profile_id!)])]
  const { data: owners } = ownerIds.length
    ? await supabase.from('profiles').select('id, full_name, email, email_notifications').in('id', ownerIds)
    : { data: [] }
  const ownerById = new Map(
    ((owners ?? []) as { id: string; full_name: string | null; email: string | null; email_notifications: boolean }[]).map(
      (o) => [o.id, o]
    )
  )

  const plan = due
    .map(({ ws, reminder }) => ({ ws, reminder, owner: ownerById.get(ws.owner_profile_id!) }))
    .filter((p) => p.owner?.email && p.owner.email_notifications !== false)
    .slice(0, GUNLUK_TAVAN)
  // Günlük tavan ortak: deneme/lisans hatırlatmaları önce.
  const activationPlan = activations
    .map(({ ws, activation }) => ({ ws, activation, owner: ownerById.get(ws.owner_profile_id!) }))
    .filter((p) => p.owner?.email && p.owner.email_notifications !== false)
    .slice(0, Math.max(0, GUNLUK_TAVAN - plan.length))

  if (kuru) {
    return NextResponse.json({
      kuru: true,
      configured: emailConfigured(),
      count: plan.length,
      items: plan.map((p) => ({
        workspace_id: p.ws.id,
        kind: p.reminder.kind,
        days_left: p.reminder.daysLeft,
        to: maskEmail(p.owner!.email!),
      })),
      activation: activationPlan.map((p) => ({ workspace_id: p.ws.id, kind: p.activation.kind, to: maskEmail(p.owner!.email!) })),
    })
  }

  const counts: Record<SendStatus, number> = { sent: 0, duplicate: 0, skipped: 0, failed: 0 }
  for (const p of plan) {
    const status = await sendEmail({
      kind: p.reminder.kind,
      dedupeKey: p.reminder.dedupeKey,
      to: p.owner!.email!,
      profileId: p.owner!.id,
      workspaceId: p.ws.id,
      content: reminderEmail({ kind: p.reminder.kind, teacherName: p.owner!.full_name, endsAt: p.reminder.endsAt }),
    })
    counts[status]++
  }
  for (const p of activationPlan) {
    const status = await sendEmail({
      kind: p.activation.kind,
      dedupeKey: p.activation.dedupeKey,
      to: p.owner!.email!,
      profileId: p.owner!.id,
      workspaceId: p.ws.id,
      content: activationEmail({ kind: p.activation.kind, teacherName: p.owner!.full_name }),
    })
    counts[status]++
  }

  // VELİ HAFTALIK ÖZETİ (182): yalnız PARENT_WEEKLY_EMAIL=1 iken ve
  // İstanbul'da Pazar günü. E-posta günlük tavanı öğretmen iletileriyle
  // paylaşır; push (P6c) tavana girmez ve e-posta kurulu olmasa da gider.
  // Kendi cron_runs satırı olur.
  if (parentWeeklyEnabled() && isWeeklyDay(now)) {
    const emailOk = emailConfigured()
    const weekly = await runParentWeekly(
      supabase,
      now,
      emailOk ? GUNLUK_TAVAN - plan.length - activationPlan.length : 0,
      emailOk ? sendEmail : async () => 'skipped' as const
    )
    if (weekly.error) console.error('[cron/hatirlatmalar] veli haftalık özeti:', weekly.error)
    await supabase.from('cron_runs').insert({
      job: 'veli-haftalik',
      started_at: startedAt,
      finished_at: new Date().toISOString(),
      ok: !weekly.error && weekly.counts.failed === 0,
      affected: weekly.counts.sent + (weekly.pushQueued ?? 0),
      error: weekly.error ?? (weekly.counts.failed ? `failed:${weekly.counts.failed}` : null),
    })
  }

  // 131'in saklama taahhüdü: 180 günden eski kayıtlar.
  const { error: purgeError } = await supabase
    .from('email_log')
    .delete()
    .lt('created_at', new Date(now.getTime() - 180 * 86_400_000).toISOString())
  if (purgeError) console.error('[cron/hatirlatmalar] email_log temizliği başarısız:', purgeError.code)

  // 158'in saklama taahhüdü: anonim pazarlama olayları 180 gün.
  const { error: eventsPurgeError } = await supabase
    .from('marketing_events')
    .delete()
    .lt('created_at', new Date(now.getTime() - 180 * 86_400_000).toISOString())
  if (eventsPurgeError) console.error('[cron/hatirlatmalar] marketing_events temizliği başarısız:', eventsPurgeError.code)

  // 166'nın KVKK taahhüdü: silinen öğrenci ve hata kayıtlarının
  // fotoğrafları depodan da silinir. Hata hatırlatma işini durdurmaz.
  const storageCleanup = await processStorageCleanup(supabase).catch(error => {
    console.error('[cron/hatirlatmalar] depo temizliği başarısız:', (error as Error)?.message)
    return null
  })

  // P0-3: ödeme sayfasına hiç ulaşmamış (belirteçsiz) 24 saatlik
  // siparişler kapanır; kendi cron_runs satırı olur.
  const abandoned = await abandonTokenlessOrders(supabase, now)
  if (abandoned.error) console.error('[cron/hatirlatmalar] belirteçsiz sipariş kapatma başarısız:', abandoned.error)
  await supabase.from('cron_runs').insert({
    job: 'siparis-terk',
    started_at: startedAt,
    finished_at: new Date().toISOString(),
    ok: !abandoned.error,
    affected: abandoned.cancelled,
    error: abandoned.error ?? null,
  })

  // P0-3: ödeme sayfasına ulaşmış ama callback'i hiç gelmemiş siparişler
  // sağlayıcıya sorulur; sonuç callback'le aynı yoldan işlenir.
  const reconciled = await reconcileTokenedOrders(supabase, {
    retrieve: retrieveCheckoutResult,
    verify: verifyCheckoutResult,
    isSuccessful: isPaymentSuccessful,
  }, now)
  if (reconciled.error) console.error('[cron/hatirlatmalar] sipariş mutabakatı başarısız:', reconciled.error)
  await supabase.from('cron_runs').insert({
    job: 'siparis-mutabakat',
    started_at: startedAt,
    finished_at: new Date().toISOString(),
    ok: !reconciled.error,
    affected: reconciled.paid + reconciled.failed,
    error: reconciled.error ?? (reconciled.pending ? `bekleyen:${reconciled.pending}` : null),
  })

  // 180: 14 günlük iade süresi dolan partner hakedişleri ödenebilir olur.
  const matured = await approveMaturedCommissions(supabase)
  if (matured.error) console.error('[cron/hatirlatmalar] partner hakedişi onaylanamadı:', matured.error)
  await supabase.from('cron_runs').insert({
    job: 'partner-hakedis',
    started_at: startedAt,
    finished_at: new Date().toISOString(),
    ok: !matured.error,
    affected: matured.approved,
    error: matured.error ?? null,
  })

  const ok = counts.failed === 0
  const { error: logError } = await supabase.from('cron_runs').insert({
    job: 'hatirlatmalar',
    started_at: startedAt,
    finished_at: new Date().toISOString(),
    ok,
    affected: counts.sent,
    error: ok ? (emailConfigured() ? null : 'email_not_configured') : `failed:${counts.failed}`,
  })
  if (logError) console.error('[cron/hatirlatmalar] cron_runs yazılamadı:', logError.message)

  // GOOGLE CALENDAR GÜNLÜK YEDEK EŞİTLEME (157). Vercel Hobby planında
  // ayrı bir zamanlanmış iş tanımlanamıyor (en fazla iki, ikisi kullanımda);
  // asıl eşitleme sayfa açılışında ve "Şimdi eşitle" ile. Burada öğretmen
  // sayfayı hiç açmasa da plan günde bir kez güncellenir. Hata hatırlatma
  // işini etkilemez; bağlantıya yazılır.
  const calendar = await syncAllCalendars(supabase)

  console.log(`[cron/hatirlatmalar] ${JSON.stringify(counts)} siparis-terk=${abandoned.cancelled} mutabakat=${JSON.stringify(reconciled)} partner-hakedis=${matured.approved} calendar=${JSON.stringify(calendar)} storage=${JSON.stringify(storageCleanup)}`)
  return NextResponse.json({ ok, ...counts, calendar, storageCleanup, time: new Date().toISOString() })
}

/** Etkin bağlantıları sırayla, süre bütçesiyle eşitler (service_role, CRON_SECRET arkasında). */
async function syncAllCalendars(supabase: SupabaseClient): Promise<{ synced: number; failed: number; skipped: number }> {
  const result = { synced: 0, failed: 0, skipped: 0 }
  if (!calendarConfigured()) return result
  const { data } = await supabase
    .from('calendar_connections')
    .select('id')
    .eq('status', 'active')
    .order('last_synced_at', { ascending: true, nullsFirst: true })
    .limit(50)
  const deadline = Date.now() + 40_000
  for (const conn of (data ?? []) as { id: string }[]) {
    if (Date.now() > deadline) {
      result.skipped++
      continue
    }
    const summary = await syncConnection(supabase, conn.id).catch(() => null)
    if (summary?.ok) result.synced++
    else result.failed++
  }
  return result
}

/**
 * Aktivasyon adayları için öğrenci, ödev ve veli sayıları — dört sorgu,
 * alan sayısından bağımsız. Okunamayan sayı "0" sayılmaz: o alan bugün
 * atlanır (yanlış "ilk öğrencini ekle" iletisi gitmesin).
 */
async function loadActivations(
  db: SupabaseClient,
  workspaces: { id: string; plan: string; status: string; is_library: boolean; owner_profile_id: string | null; created_at: string }[],
  now: Date
): Promise<{ ws: (typeof workspaces)[number]; activation: Activation }[]> {
  if (!workspaces.length) return []
  const ids = workspaces.map((w) => w.id)
  const [students, batches, invites, links] = await Promise.all([
    db.from('students').select('workspace_id').in('workspace_id', ids).neq('status', 'archived'),
    db.from('homework_batches').select('workspace_id').in('workspace_id', ids).neq('status', 'cancelled'),
    db.from('invitations').select('workspace_id').in('workspace_id', ids).eq('role', 'parent'),
    db.from('parent_student_links').select('workspace_id').in('workspace_id', ids),
  ])
  if (students.error || batches.error || invites.error || links.error) {
    console.error('[cron/hatirlatmalar] aktivasyon sayıları okunamadı; bugün atlanıyor')
    return []
  }
  const count = (rows: { workspace_id: string }[] | null) => {
    const m = new Map<string, number>()
    for (const r of rows ?? []) m.set(r.workspace_id, (m.get(r.workspace_id) ?? 0) + 1)
    return m
  }
  const s = count(students.data), b = count(batches.data), i = count(invites.data), l = count(links.data)
  const out: { ws: (typeof workspaces)[number]; activation: Activation }[] = []
  for (const ws of workspaces) {
    const activation = activationFor(
      {
        workspaceId: ws.id,
        plan: ws.plan,
        status: ws.status,
        isLibrary: ws.is_library,
        createdAt: ws.created_at,
        students: s.get(ws.id) ?? 0,
        homeworkBatches: b.get(ws.id) ?? 0,
        parentLinks: (i.get(ws.id) ?? 0) + (l.get(ws.id) ?? 0),
      },
      now
    )
    if (activation) out.push({ ws, activation })
  }
  return out
}
