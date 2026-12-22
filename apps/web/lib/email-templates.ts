// E-POSTA ŞABLONLARI — saf (SaaS planı A2). Testli: tests/email-templates.test.ts
//
// Her ileti: ne oldu, ne yapmalı, TEK bağlantı, neden aldığın ve nasıl
// kapatacağın. Düz HTML (satır içi stil — e-posta istemcileri harici CSS
// okumaz) + düz metin sürümü (bazı istemciler ve spam filtreleri ister).
//
// Kullanıcıdan gelen her değer (ad, alan adı) kaçışlanır: adında `<` olan
// bir öğretmen iletinin yapısını bozamaz.

import { BRAND, absoluteUrl } from '@/lib/brand'
import type { ReminderKind } from '@/lib/reminders'
import type { ActivationKind } from '@/lib/activation-emails'

export interface EmailContent {
  subject: string
  html: string
  text: string
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const dateFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' })

/** "30 Eylül" — İstanbul takvimiyle. */
export function formatDayTr(iso: string): string {
  return dateFmt.format(new Date(iso))
}

interface Layout {
  greetingName: string | null
  paragraphs: string[]
  cta: { label: string; path: string }
  /** Hizmet iletisi mi (kapatılabilir) yoksa işlem iletisi mi (makbuz). */
  optOut: boolean
  /** Varsayılan alt notun yerine (ör. veliye giden iletide kendi kapatma bağlantısı). */
  footer?: string
}

function render(subject: string, l: Layout): EmailContent {
  const hello = l.greetingName ? `Merhaba ${l.greetingName},` : 'Merhaba,'
  const url = absoluteUrl(l.cta.path)
  const footer = l.footer
    ? l.footer
    : l.optOut
    ? `Bu iletiyi ${BRAND.name} hesabınızla ilgili olduğu için aldınız. Hatırlatmaları Ayarlar sayfasından kapatabilirsiniz: ${absoluteUrl('/teacher/ayarlar')}`
    : `Bu iletiyi ${BRAND.name} hesabınızdaki bir işlem nedeniyle aldınız.`

  const text = [hello, '', ...l.paragraphs.flatMap((p) => [p, '']), `${l.cta.label}: ${url}`, '', '—', footer].join('\n')

  const p = (s: string) =>
    `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#1f2328">${escapeHtml(s)}</p>`
  const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px;background:#f6f7f9;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e4e6ea;border-radius:10px;padding:28px">
<p style="margin:0 0 20px;font-size:18px;font-weight:700;color:#1f2328">${escapeHtml(BRAND.name)}</p>
${p(hello)}
${l.paragraphs.map(p).join('\n')}
<p style="margin:24px 0"><a href="${escapeHtml(url)}" style="display:inline-block;background:#1f2328;color:#ffffff;text-decoration:none;padding:11px 18px;border-radius:8px;font-size:15px;font-weight:600">${escapeHtml(l.cta.label)}</a></p>
<p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#6b7280">${escapeHtml(footer)}</p>
</div></body></html>`

  return { subject, html, text }
}

// ------------------------------------------------------------
// Deneme ve lisans hatırlatmaları
// ------------------------------------------------------------

export function reminderEmail(input: {
  kind: ReminderKind
  teacherName: string | null
  endsAt: string
}): EmailContent {
  const name = input.teacherName?.trim().split(/\s+/)[0] ?? null
  const day = formatDayTr(input.endsAt)
  const plan = { label: 'Planınızı seçin', path: '/teacher/ayarlar/abonelik' }
  const renew = { label: 'Lisansınızı yenileyin', path: '/teacher/ayarlar/abonelik' }
  const keep = 'Verilerinizin hiçbiri silinmez; plan aldığınızda kaldığınız yerden devam edersiniz.'

  switch (input.kind) {
    case 'trial_3':
      return render(`${BRAND.name} denemeniz ${day} tarihinde bitiyor`, {
        greetingName: name,
        paragraphs: [`Deneme süreniz ${day} tarihinde bitiyor. Öğrencilerinizin takibi kesintisiz sürsün isterseniz öğrenci sayınıza ve süreye göre planınızı şimdi seçebilirsiniz.`, keep],
        cta: plan,
        optOut: true,
      })
    case 'trial_1':
      return render(`${BRAND.name} denemeniz yarın bitiyor`, {
        greetingName: name,
        paragraphs: [`Deneme süreniz ${day} tarihinde, yani yarın bitiyor. Bittiğinde öğrenci ve veli ekranları da kapanır.`, keep],
        cta: plan,
        optOut: true,
      })
    case 'trial_ended':
      return render(`${BRAND.name} deneme süreniz doldu`, {
        greetingName: name,
        paragraphs: ['Deneme süreniz doldu ve çalışma alanınız şu an erişime kapalı.', keep],
        cta: plan,
        optOut: true,
      })
    case 'license_7':
      return render(`${BRAND.name} lisansınız ${day} tarihinde bitiyor`, {
        greetingName: name,
        paragraphs: [`Lisansınız ${day} tarihinde bitiyor. Yenilediğinizde yeni süre mevcut bitişin üstüne eklenir; bir gün bile kaybetmezsiniz.`],
        cta: renew,
        optOut: true,
      })
    case 'license_1':
      return render(`${BRAND.name} lisansınız yarın bitiyor`, {
        greetingName: name,
        paragraphs: [`Lisansınız ${day} tarihinde, yani yarın bitiyor. Bittiğinde öğrenci ve veli ekranları da kapanır.`, keep],
        cta: renew,
        optOut: true,
      })
    case 'license_ended':
      return render(`${BRAND.name} lisansınızın süresi doldu`, {
        greetingName: name,
        paragraphs: ['Lisansınızın süresi doldu ve çalışma alanınız şu an erişime kapalı.', keep],
        cta: renew,
        optOut: true,
      })
  }
}

// ------------------------------------------------------------
// Aktivasyon (S3-4): deneme haftasında bir sonraki adım
// ------------------------------------------------------------

export function activationEmail(input: { kind: ActivationKind; teacherName: string | null }): EmailContent {
  const name = input.teacherName?.trim().split(/\s+/)[0] ?? null

  switch (input.kind) {
    case 'activation_student':
      return render('İlk öğrencinizi ekleyin', {
        greetingName: name,
        paragraphs: [
          `${BRAND.name}'i denemenin en kısa yolu bir öğrenciyle başlamak. Ad, sınıf ve veli telefonu yeterli; birkaç dakika sürer.`,
          'Öğrenciyi ekledikten sonra ödev verebilir, haftalık akışını takip edebilirsiniz.',
        ],
        cta: { label: 'Öğrenci ekle', path: '/teacher/students/new' },
        optOut: true,
      })
    case 'activation_homework':
      return render('İlk ödevi verin', {
        greetingName: name,
        paragraphs: [
          'Öğrenciniz hazır. Şimdi ona ilk ödevi verin: kitaptan sayfa aralığı ya da kendi göreviniz. Öğrenci teslim ettiğinde onayınızı bekleyen işler panonuzda görünür.',
          'Kimin ödevini yaptığını, kimin geride kaldığını buradan izlersiniz.',
        ],
        cta: { label: 'Öğrencilerime git', path: '/teacher/students' },
        optOut: true,
      })
    case 'activation_parent':
      return render('Veli bağlantısını gönderin', {
        greetingName: name,
        paragraphs: [
          'Ödevler akmaya başladı. Veliyi de dahil edin: davet bağlantısıyla veli, çocuğunun teslim ve ilerleme durumunu uygulama indirmeden web\'den görür.',
          'Velinin "ödevini yaptı mı?" sorusu böylece size gelmeden cevaplanır.',
        ],
        cta: { label: 'Öğrencilerime git', path: '/teacher/students' },
        optOut: true,
      })
  }
}

// ------------------------------------------------------------
// Veli haftalık özeti (§5.1-3, 182)
// ------------------------------------------------------------

export function parentWeeklyEmail(input: {
  parentName: string | null
  studentName: string
  studentId: string
  summary: { dueThisWeek: number; completed: number; pendingApproval: number; overdue: number }
  nextSessionAt: string | null
  unsubscribePath: string
}): EmailContent {
  const name = input.parentName?.trim().split(/\s+/)[0] ?? null
  const child = input.studentName.trim().split(/\s+/)[0] || input.studentName
  const s = input.summary
  const paragraphs: string[] = []

  if (s.dueThisWeek > 0) {
    const parts = [`${s.completed} tanesi öğretmen tarafından onaylandı`]
    if (s.pendingApproval > 0) parts.push(`${s.pendingApproval} tanesi teslim edildi, onay bekliyor`)
    paragraphs.push(`Bu hafta ${child} için teslim tarihi gelen ${s.dueThisWeek} ödev vardı: ${parts.join('; ')}.`)
  } else {
    paragraphs.push(`Bu hafta ${child} için teslim tarihi gelen ödev yoktu.`)
  }
  paragraphs.push(
    s.overdue > 0
      ? `Süresi geçmiş ve hâlâ açık ${s.overdue} ödev var.`
      : 'Süresi geçmiş açık ödev yok.'
  )
  if (input.nextSessionAt) {
    const at = new Intl.DateTimeFormat('tr-TR', {
      weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul',
    }).format(new Date(input.nextSessionAt))
    paragraphs.push(`Sıradaki ders: ${at}.`)
  }

  return render(`${child} · haftalık özet`, {
    greetingName: name,
    paragraphs,
    cta: { label: 'Ayrıntıları gör', path: `/parent?student=${encodeURIComponent(input.studentId)}` },
    optOut: true,
    footer: `Bu özeti ${BRAND.name}'de bağlı olduğunuz öğrenci için her Pazar alırsınız. Almak istemiyorsanız: ${absoluteUrl(input.unsubscribePath)}`,
  })
}
