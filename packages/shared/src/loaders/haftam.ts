import type { SupabaseClient } from '@supabase/supabase-js'
import { compareHomeworkItems, localDateString } from '../homework-status'
import { groupIntoCards, sortCardsForDay, type HaftamCard, type HaftamDay, type HaftamWork } from '../haftam'
import { loadStudentCourses, loadStudentTasks } from '../academic-tasks-load'
import type { AcademicTask } from '../academic-tasks'
import {
  calculateFlowPace,
  dailyDelivery,
  distributionState,
  dueLabel,
  isLateAdded,
  type PaceBand,
} from '../weekly-flow'
import { weekTrailDays, type TrailDay } from '../week-trail'

// HAFTAM GÖRÜNÜMÜ — web (/student/haftam) ve mobil (Haftam) için TEK yükleyici
// (docs/mobile-plan.md §3.2). Tempo, dağıtım cümlesi, günlük dağılım ve son
// teslim metni öğretmen ekranının kullandığı aynı fonksiyonlardan
// (weekly-flow) gelir; ikinci bir hesap yazılmaz.
//
// SORGU HATASI BOŞ VERİ GİBİ OKUNMAZ (B01): herhangi bir sorgu düşerse hata
// fırlatılır. Kısmi ekran güvenli değil — öğrenci boş sandığı notunu yeniden
// yazıp kayıtlı olanın üzerine yazardı.

export interface HaftamView {
  startsAt: string
  dueAt: string
  dueSource: 'anchor' | 'custom'
  /** Son teslimin metni — weekly-flow `dueLabel` üretir. */
  dueText: string
  /** Yükleyicinin yerel günü (YYYY-MM-DD, Europe/Istanbul). */
  today: string
  total: number
  delivered: number
  remaining: number
  distribution: { planned: number; total: number; unplanned: number; phrase: string }
  pace: { startingPerDay: number; requiredPerDay: number; band: PaceBand } | null
  days: HaftamDay[]
  /** Haftanın izi (web-ux-plan §8). */
  trail: TrailDay[]
  unplanned: HaftamCard[]
  /** M1.0-03: havuzdaki akademik görevler (günü seçilmemiş). */
  poolTasks: AcademicTask[]
  /** Öğretmenin verdiği akademik görevler: tamamlanan / toplam. */
  taskSummary: { teacherDone: number; teacherTotal: number }
  flowId: string
  courses: { id: string; name: string }[]
}

/** Açık çalışma haftası yoksa null (boş durum, hata değil). */
export async function loadHaftamView(
  db: SupabaseClient,
  ctx: { studentId: string; workspaceId: string },
  now: Date = new Date()
): Promise<HaftamView | null> {
  const flowRes = await db
    .from('weekly_flows')
    .select('id, starts_at, due_at, due_source')
    .eq('student_id', ctx.studentId)
    .eq('workspace_id', ctx.workspaceId)
    .eq('status', 'active')
    .maybeSingle()
  if (flowRes.error) throw flowRes.error
  const flow = flowRes.data

  // HAFTA MANUEL AÇILIR (bilinçli): açık akış yoksa boş durum gösterilir.
  if (!flow) return null

  const startsAt = new Date(flow.starts_at as string)
  const dueAt = new Date(flow.due_at as string)

  // GÖREV DEVRİ BURADA YAPILMAZ (İz V2 R04, 153): eskiden her açılışta
  // tarihsiz açık görevler aktif haftaya taşınıyordu; öğretmenin hafta
  // geçişinde SEÇMEDİĞİ görev de taşınırdı. Devir artık hafta açılırken
  // olur. Açık görevler eski haftadan da okunur (aşağıdaki süzgeç).

  // AKADEMİK GÖREVLER: bu haftanınkiler + önceki haftadan açık kalanlar.
  const [allTasks, courses] = await Promise.all([
    loadStudentTasks(db, { studentId: ctx.studentId, statuses: ['open', 'done'] }),
    loadStudentCourses(db, { studentId: ctx.studentId }),
  ])
  const tasks: AcademicTask[] = allTasks.filter(
    t => t.weeklyFlowId === flow.id || t.status === 'open'
  )

  // Haftanın yükü: yalnız BU akışa bağlı, aktif partilerin kalemleri.
  // `hb.status='active'` süzgeci, aktif yükten çıkarılmış ödevin
  // (R7-06.01) haftanın yükünde görünmesini engelliyor —
  // student_active_flow_load_view da aynı süzgeci kullanıyor.
  const itemsRes = await db
    .from('homework_items')
    .select(
      `id, status, submitted_at, rejected_at, planned_for_date, teacher_note,
       homework_batches!inner(id, title, due_date, created_at, weekly_flow_id, status),
       books(id, title, subject, tracking_mode),
       book_sections(id, title, order_index),
       book_tests(title, order_index, page_start)`
    )
    .eq('workspace_id', ctx.workspaceId)
    .eq('homework_batches.weekly_flow_id', flow.id)
    .eq('homework_batches.status', 'active')
    .neq('status', 'cancelled')
  if (itemsRes.error) throw itemsRes.error
  const items = itemsRes.data ?? []

  // ÖĞRENCİNİN KENDİ YAZDIKLARI (R8 · 101).
  //
  // Üçü de haftanın penceresiyle sınırlı okunuyor: Haftam geçmiş
  // haftaların defteri değil, AKTİF haftanın ekranı.
  //
  // KİŞİSEL AJANDA BU SORGUDAN ÖTEYE GİTMEZ: aşağıdaki hiçbir sayaç,
  // tempo hesabı ya da öğretmene giden alan onu okumaz (§14, §21).
  const windowStart = localDateString(startsAt)
  const windowEnd = localDateString(dueAt)
  const inWindow = (d: string | null) => (d && d >= windowStart && d <= windowEnd ? d : null)

  const [dayNotesRes, personalItemsRes, itemNotesRes] = await Promise.all([
    db
      .from('student_day_notes')
      .select('note_date, note_text')
      .eq('student_id', ctx.studentId)
      .gte('note_date', windowStart)
      .lte('note_date', windowEnd),
    db
      .from('student_personal_items')
      .select('id, item_date, title, done, order_index')
      .eq('student_id', ctx.studentId)
      .gte('item_date', windowStart)
      .lte('item_date', windowEnd)
      .order('order_index'),
    db
      .from('homework_item_notes')
      .select('homework_item_id, note_text')
      .eq('student_id', ctx.studentId),
  ])
  for (const r of [dayNotesRes, personalItemsRes, itemNotesRes]) if (r.error) throw r.error
  const dayNotes = dayNotesRes.data ?? []
  const personalItems = personalItemsRes.data ?? []
  const itemNotes = itemNotesRes.data ?? []

  const dayNoteByDate = new Map<string, string>()
  for (const n of dayNotes) {
    dayNoteByDate.set(n.note_date as string, n.note_text as string)
  }

  const noteByItemId = new Map<string, string>()
  for (const n of itemNotes) {
    noteByItemId.set(n.homework_item_id as string, n.note_text as string)
  }

  // Supabase gömülü ilişkileri dizi olarak tipleyebiliyor; tek satırlık
  // ilişkiler BİR KEZ normalize ediliyor (öğretmen ekranının deseni).
  const one = <T,>(v: T | T[] | null | undefined): T | null =>
    Array.isArray(v) ? (v[0] ?? null) : (v ?? null)

  const rows = items.map(r => {
    const batch = one(
      r.homework_batches as unknown as { id: string; title: string | null; created_at: string }
    )
    const book = one(r.books as unknown as { id: string; title: string; subject: string | null })
    const section = one(
      r.book_sections as unknown as { id: string; title: string; order_index: number | null }
    )
    const test = one(
      r.book_tests as unknown as {
        title: string
        order_index: number | null
        page_start: number | null
      }
    )

    return {
      id: r.id as string,
      status: r.status as string,
      // TESLİM = ÖĞRENCİNİN GÖNDERİMİ, öğretmenin onayı DEĞİL (kabul #8
      // ve 081). `submitted_at` onayda korunur, iadede NULL'lanır: onay
      // ilerlemeyi geriye düşürmez, iade edilen iş yeniden gönderilene
      // kadar sayılmaz.
      submittedAt: (r.submitted_at as string | null) ?? null,
      deliveredOn: r.submitted_at ? localDateString(new Date(r.submitted_at as string)) : null,
      rejectedAt: (r.rejected_at as string | null) ?? null,
      // Öğretmen haftayı kısaltınca dışarıda kalan gün plan sayılmaz; iş
      // planlanmamışlara döner, yoksa hiçbir günde görünmezdi.
      plannedForDate: inWindow(r.planned_for_date as string | null),
      // İADE DİLİ ÖĞRENCİYE "RED" OLARAK GÖSTERİLMEZ (§11): öğretmenin
      // notu görünür, bürokratik durum adı görünmez.
      teacherNote: (r.teacher_note as string | null) ?? null,
      bookId: book?.id ?? null,
      sectionId: section?.id ?? null,
      publishedAt: batch ? new Date(batch.created_at) : null,
      bookTitle: book?.title ?? 'Kaynaksız',
      subject: book?.subject ?? null,
      sectionTitle: section?.title ?? '',
      testTitle: test?.title ?? '',
      sectionOrderIndex: section?.order_index ?? null,
      unitOrderIndex: test?.order_index ?? test?.page_start ?? null,
    }
  })

  const total = rows.length
  const delivered = rows.filter(r => r.submittedAt !== null).length

  // Tempo yayın anından başlar (§4), akışın açılışından değil: ödev
  // Pazartesi görünür olduysa öğrenci Pazar sabahından beri gecikmiş
  // sayılmaz.
  const firstPublishedAt =
    rows
      .map(r => r.publishedAt)
      .filter((d): d is Date => d !== null)
      .sort((a, b) => a.getTime() - b.getTime())[0] ?? null

  const pace = calculateFlowPace({
    totalUnits: total,
    deliveredUnits: delivered,
    firstPublishedAt,
    dueAt,
    now,
  })

  // Günlük dağılım: pencere üretimi lib'de, çünkü aynı gün dizisi
  // öğretmen ekranında da kullanılıyor.
  const daily = dailyDelivery({
    deliveries: rows.map(r => (r.submittedAt ? new Date(r.submittedAt) : null)),
    startsAt,
    dueAt,
  })

  // Öğrencinin kendi planı gün gün. `dailyDelivery` teslimleri sayıyor;
  // plan ayrı bir eksen ve aynı gün dizisine bindiriliyor.
  const plannedByDay = new Map<string, number>()
  for (const r of rows) {
    if (!r.plannedForDate) continue
    plannedByDay.set(r.plannedForDate, (plannedByDay.get(r.plannedForDate) ?? 0) + 1)
  }

  const works: HaftamWork[] = rows
    .slice()
    // SIRA DETERMİNİSTİK (R7-06.07) — öğrencinin Ödevlerim ekranıyla
    // aynı sıra. Aynı kapsamın iki ekranda iki sırada görünmesi,
    // "hangisi doğru" sorusunu doğururdu.
    .sort(compareHomeworkItems)
    .map(r => ({
      id: r.id,
      bookTitle: r.bookTitle,
      subject: r.subject,
      sectionTitle: r.sectionTitle,
      testTitle: r.testTitle,
      plannedForDate: r.plannedForDate,
      submitted: r.submittedAt !== null,
      deliveredOn: r.deliveredOn,
      approved: r.status === 'completed',
      returned: r.rejectedAt !== null && r.status === 'pending',
      // Hafta ortasında eklenen iş: öğrencinin mevcut dağılımı bunu
      // içermiyor ve sistem kendiliğinden dağıtmıyor (kabul #6).
      lateAdded: isLateAdded({ publishedAt: r.publishedAt, firstPublishedAt }),
      bookId: r.bookId,
      sectionId: r.sectionId,
      note: noteByItemId.get(r.id) ?? null,
      teacherNote: r.teacherNote,
    }))

  const view = {
    startsAt: startsAt.toISOString(),
    dueAt: dueAt.toISOString(),
    dueSource: (flow.due_source as 'anchor' | 'custom') ?? 'anchor',
    // SON TESLİMİN METNİ TEK YERDEN (R7-06.06): aynı `due_at` için
    // farklı kartların çelişkili metin üretmesine izin verilmiyor.
    dueText: dueLabel({ dueAt, now }),
    today: localDateString(now),
    total,
    delivered,
    remaining: Math.max(0, total - delivered),
    distribution: distributionState({
      totalUnits: total,
      plannedUnits: rows.filter(r => r.plannedForDate !== null).length,
    }),
    pace: pace
      ? {
          startingPerDay: pace.startingPerDay,
          requiredPerDay: pace.requiredPerDay,
          band: pace.band,
        }
      : null,
    // ============================================================
    // GÜN SÜTUNLARI (§2, §4)
    //
    // Gün dizisi yine `dailyDelivery`'den geliyor — ikinci bir gün
    // penceresi hesabı yazılmadı. Her güne o günün kartları, gün notu ve
    // kişisel maddeleri bindiriliyor; sütun içindeki sıra §4'te
    // kilitlenmiş: MatMüh Çalışmaları -> Gün Notu -> Kişisel Alan.
    // ============================================================
    days: daily.days.map(d => ({
      date: d.date,
      weekday: d.weekday,
      delivered: d.delivered,
      planned: plannedByDay.get(d.date) ?? 0,
      cards: sortCardsForDay(groupIntoCards(works.filter(w => w.plannedForDate === d.date))),
      tasks: tasks.filter(t => t.plannedForDate === d.date),
      dayNote: dayNoteByDate.get(d.date) ?? null,
      personalItems: personalItems
        .filter(p => (p.item_date as string) === d.date)
        .map(p => ({
          id: p.id as string,
          title: p.title as string,
          done: p.done as boolean,
        })),
    })),
    // PLANLANMAMIŞLAR (§6): öğretmenin verdiği ama öğrencinin henüz bir
    // güne koymadığı resmi çalışmalar. Haftanın en altında, tam
    // genişlikte durur.
    unplanned: groupIntoCards(works.filter(w => w.plannedForDate === null)),
    // Bu Haftanın Havuzu (M1.0-03 §7): günü olmayan ya da haftanın
    // penceresi dışında kalmış görevler.
    poolTasks: tasks.filter(
      t => t.plannedForDate === null || !daily.days.some(d => d.date === t.plannedForDate)
    ),
    taskSummary: {
      teacherDone: tasks.filter(t => t.createdByRole === 'teacher' && t.status === 'done').length,
      teacherTotal: tasks.filter(t => t.createdByRole === 'teacher').length,
    },
    flowId: flow.id as string,
    courses: courses.filter(c => c.active).map(c => ({ id: c.scopeId, name: c.name })),
  }
  return { ...view, trail: trailOf(view) }
}

type WeekWork = Pick<HaftamView, 'days' | 'unplanned' | 'poolTasks'>

/** Haftanın izi: listede görünen her iş (kitap işi ve görev) bir kez sayılır. */
function trailOf({ days, unplanned, poolTasks }: WeekWork): TrailDay[] {
  const works = [...days.flatMap(d => d.cards), ...unplanned].flatMap(c => c.works)
  const tasks = [...days.flatMap(d => d.tasks ?? []), ...poolTasks]
  return weekTrailDays(
    days.map(d => d.date),
    [
      ...works.map(w => ({ plannedForDate: w.plannedForDate, deliveredOn: w.deliveredOn ?? null })),
      ...tasks.map(t => ({ plannedForDate: t.plannedForDate, deliveredOn: t.completedAt ? localDateString(new Date(t.completedAt)) : null })),
    ]
  )
}
const withTrail = (view: HaftamView): HaftamView => ({ ...view, trail: trailOf(view) })

/**
 * `ids` şimdi teslim edildi: aynı görünümün ilerletilmiş hâli. "Bitti"ye
 * dokununca ekran sunucudan yeniden okumayı beklemez; sonraki okuma bunun
 * yerine geçer. Sayılar yükleyicidekiyle aynı kurala uyar: gün sayacı teslim
 * gününe, iz işin planlandığı güne (yoksa teslim gününe) yazılır.
 */
export function deliverWorks(view: HaftamView, ids: readonly string[]): HaftamView {
  const wanted = new Set(ids)
  const all = [...view.days.flatMap(d => d.cards), ...view.unplanned].flatMap(c => c.works)
  const fresh = all.filter(w => wanted.has(w.id) && !w.submitted)
  if (fresh.length === 0) return view

  const mark = (cards: HaftamCard[]) =>
    cards.map(card => {
      if (!card.works.some(w => wanted.has(w.id))) return card
      const works = card.works.map(w => (wanted.has(w.id) ? { ...w, submitted: true, returned: false, deliveredOn: w.deliveredOn ?? view.today } : w))
      return { ...card, works, submitted: works.every(w => w.submitted), hasReturned: works.some(w => w.returned) }
    })
  return withTrail({
    ...view,
    delivered: view.delivered + fresh.length,
    remaining: Math.max(0, view.remaining - fresh.length),
    days: view.days.map(d => ({ ...d, delivered: d.delivered + (d.date === view.today ? fresh.length : 0), cards: mark(d.cards) })),
    unplanned: mark(view.unplanned),
  })
}

/** `ids` başka güne (ya da plandan dışarı, `null`) taşınmış hâli; kartlar yeniden gruplanır. */
export function moveWorks(view: HaftamView, ids: readonly string[], date: string | null): HaftamView {
  const wanted = new Set(ids)
  const works = [...view.days.flatMap(d => d.cards), ...view.unplanned].flatMap(c => c.works)
  if (!works.some(w => wanted.has(w.id) && w.plannedForDate !== date)) return view

  const next = works.map(w => (wanted.has(w.id) ? { ...w, plannedForDate: date } : w))
  return withTrail({
    ...view,
    days: view.days.map(d => {
      const own = next.filter(w => w.plannedForDate === d.date)
      return { ...d, planned: own.length, cards: sortCardsForDay(groupIntoCards(own)) }
    }),
    unplanned: groupIntoCards(next.filter(w => w.plannedForDate === null)),
    distribution: distributionState({ totalUnits: view.distribution.total, plannedUnits: next.filter(w => w.plannedForDate !== null).length }),
  })
}

/** Akademik görev değişti (bitti, süre eklendi, günü değişti): aynı görünümde yerine konur. */
export function updateTask(view: HaftamView, id: string, change: Partial<AcademicTask>): HaftamView {
  const tasks = [...view.days.flatMap(d => d.tasks ?? []), ...view.poolTasks].map(t => (t.id === id ? { ...t, ...change } : t))
  const dates = new Set(view.days.map(d => d.date))
  const pool = tasks.filter(t => t.plannedForDate === null || !dates.has(t.plannedForDate))
  // Yeni gelen görev listenin sonuna eklenir; var olanların sırası bozulmaz.
  const known = new Set(view.poolTasks.map(t => t.id))
  return withTrail({
    ...view,
    days: view.days.map(d => ({ ...d, tasks: tasks.filter(t => t.plannedForDate === d.date) })),
    poolTasks: [...pool.filter(t => known.has(t.id)), ...pool.filter(t => !known.has(t.id))],
  })
}
