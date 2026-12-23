import type { SupabaseClient } from '@supabase/supabase-js'
import { firstIssue, uuidSchema } from '../validation'
import { dbErrorToTr } from '../errors'
import { localDateString } from '../homework-status'

// HAFTAM SERVİSİ — web (/student/haftam) ve mobil (Haftam sekmesi) için TEK
// uygulama (docs/mobile-plan.md §3.2). İstemciyi ve öğrenci bağlamını
// ÇAĞIRAN verir; web'de getStudentContext(), mobilde useStudent(). Çalışma
// alanı istemciden değil bu bağlamdan gelir. Yetki RLS ve RPC'lerde.

export type StudentCtx = { studentId: string; workspaceId: string }
export type HaftamResult =
  | { success: true; error?: undefined; count?: number }
  | { error: string; success?: undefined; count?: undefined }

// ÖĞRENCİNİN GÜNLÜK DAĞITIMI — R7-06.03.
//
// Bu dosyanın yazdığı tek şey `homework_items.planned_for_date`. O sütun
// ÖĞRENCİNİN KENDİ PLANIDIR, resmi bir son teslim DEĞİLDİR (belge:
// *"Öğrenci haftalık yükü günlere dağıtabilmeli. Kendi planı resmi
// deadline değildir."*).
//
// Bu ayrım kodda da korunuyor: buradaki hiçbir yol
// `homework_batches.due_date` ya da `weekly_flows.due_at`'a dokunmaz —
// 077 kabul #3, "ikinci bağımsız deadline oluşturmamalı". Plan tarihi
// hiçbir gecikme hesabına da girmez; `isOverdue` yalnız due_date'e bakar.

/** `YYYY-MM-DD` mi? Plan tarihi gün düzeyinde tutulur, saat taşımaz. */
function normalizePlanDate(value: string | null | undefined): string | null | undefined {
  if (value === null || value === '') return null // planı kaldır
  if (typeof value !== 'string') return undefined
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined
}

/**
 * Bir çalışmayı bir güne koyar; `date` null ise plandan çıkarır.
 *
 * SINIR KONTROLÜ SUNUCUDA: tarih akışın penceresi içinde olmalı.
 * İstemciye güvenilseydi öğrenci haftanın dışına iş atıp kendi
 * ekranında haftayı boş gösterebilirdi. Pencerenin kendisi RPC'de
 * değil burada kontrol ediliyor, çünkü akışın başlangıcı ve kapanışı
 * zaten bu isteğin bağlamında okunuyor — RPC'de ikinci bir sorgu
 * olurdu.
 */
export async function setPlanDate(db: SupabaseClient, ctx: StudentCtx, homeworkItemId: string, date: string | null): Promise<HaftamResult> {
  const parsed = uuidSchema.safeParse(homeworkItemId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }

  const planDate = normalizePlanDate(date)
  if (planDate === undefined) return { error: 'Geçersiz tarih.' }

  if (planDate !== null) {
    // Aktif akışın penceresi. Akış yoksa planlanacak bir hafta da yok.
    const window = await assertDateInActiveFlow(db, ctx, planDate)
    if (window) return window
  }

  // Yetki ve "bu çalışma hâlâ aktif yükte mi" kontrolü RPC'de (097):
  // tek sütuna yazma hakkı, `homework_items` üzerinde öğrenciye genel
  // UPDATE açmadan ancak böyle verilebilir.
  const { error } = await db.rpc('set_homework_item_plan_date', {
    p_homework_item_id: parsed.data,
    p_date: planDate,
  })

  if (error) return { error: dbErrorToTr(error.message) }

  return { success: true }
}

// ============================================================
// HAFTAM V2 — KART İŞLEMLERİ (R8)
//
// Ekrandaki "kart" bir kayıt DEĞİL, aynı kitap/bölüm altındaki tekil
// çalışmaların görsel gruplamasıdır (§7). Bu yüzden aşağıdaki üç eylem
// de bir kimlik listesi alır: kartın o anda kapsadığı kalemler.
//
// Kart bölmek yeni çalışma üretmez, eskisini silmez, çift sayım
// oluşturmaz — yalnız ilgili kalemlerin planlanan günü değişir.
// ============================================================

/** Kimlik listesinin ortak doğrulaması. */
function parseItemIds(ids: unknown): string[] | null {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 500) return null
  const out: string[] = []
  for (const id of ids) {
    const parsed = uuidSchema.safeParse(id)
    if (!parsed.success) return null
    out.push(parsed.data)
  }
  return out
}

/**
 * Bir kartın (ya da kartın seçili parçasının) gününü değiştirir.
 *
 * `date` null ise plandan çıkarılır — kalemler "Planlanmamışlar"a döner.
 * Pencere kontrolü, tekil yoldaki (`setPlanDate`) ile aynı sebeple
 * sunucuda.
 */
export async function setPlanDates(db: SupabaseClient, ctx: StudentCtx, homeworkItemIds: string[], date: string | null): Promise<HaftamResult> {
  const ids = parseItemIds(homeworkItemIds)
  if (!ids) return { error: 'Geçersiz çalışma listesi.' }

  const planDate = date === null || date === '' ? null : normalizeDayDate(date)
  if (date !== null && date !== '' && planDate === null) return { error: 'Geçersiz tarih.' }

  if (planDate !== null) {
    const window = await assertDateInActiveFlow(db, ctx, planDate)
    if (window) return window
  }

  const { error } = await db.rpc('set_homework_items_plan_date', {
    p_homework_item_ids: ids,
    p_date: planDate,
  })

  if (error) return { error: dbErrorToTr(error.message) }

  return { success: true }
}

/**
 * Tek tik: kartın kapsadığı tüm kalemleri teslim eder (§8).
 *
 * ÖĞRENCİYE OPERASYON DİLİ GÖSTERİLMEZ. Arka planda mevcut onay akışı
 * işliyor ama öğrenci açısından cümle tek: "tikledim = işimi bitirdim."
 */
export async function submitWorkItems(db: SupabaseClient, homeworkItemIds: string[], studiedOn?: string): Promise<HaftamResult> {
  const ids = parseItemIds(homeworkItemIds)
  if (!ids) return { error: 'Geçersiz çalışma listesi.' }

  const { data, error } = await db.rpc('submit_homework_items_by_ids', {
    p_homework_item_ids: ids,
    p_studied_on: normalizeDayDate(studiedOn),
  })

  if (error) return { error: dbErrorToTr(error.message) }

  return { success: true, count: (data as { submitted_count?: number })?.submitted_count ?? 0 }
}

/**
 * Yanlış tiki geri alır (§10).
 *
 * KURAL KORUNUYOR: öğretmenin onayladığı çalışma geri alınamaz (097).
 * RPC yalnız `pending_approval` satırlara dokunur, o yüzden onaylanmış
 * bir kartta bu çağrı hiçbir şeyi değiştirmez.
 */
export async function revertWorkItems(db: SupabaseClient, homeworkItemIds: string[]): Promise<HaftamResult> {
  const ids = parseItemIds(homeworkItemIds)
  if (!ids) return { error: 'Geçersiz çalışma listesi.' }

  const { data, error } = await db.rpc('revert_homework_items_by_ids', {
    p_homework_item_ids: ids,
  })

  if (error) return { error: dbErrorToTr(error.message) }

  return { success: true, count: (data as { reverted_count?: number })?.reverted_count ?? 0 }
}

// ============================================================
// HAFTAM V2 — ÖĞRENCİNİN YAZDIKLARI (R8)
//
// Üç yazı türü: günün akademik notu (§13), çalışmaya özel akademik not
// (§12) ve kişisel ajanda (§14). Üçü de 101'de açılan tablolara yazılır.
//
// NEDEN BURADA RPC YOK
//
// `setPlanDateAction` bir RPC'den geçiyor çünkü `homework_items` ÖĞRETMENE
// ait bir tablo ve öğrenciye yalnız TEK SÜTUNU açmanın başka yolu yok.
// Aşağıdaki tablolarda satırın tamamı öğrencinindir; RLS satır düzeyinde
// zaten doğru cevabı veriyor. Gereksiz bir SECURITY DEFINER katmanı,
// korumayı artırmadan denetlenecek yüzeyi büyütürdü.
//
// ÇALIŞMA ALANI İSTEMCİDEN ALINMAZ: her zaman çağıranın öğrenci bağlamından
// (ctx) gelir ve 101'deki politika bunu ayrıca şemada da doğrular.
//
// KRİTİK İLKE (§13): öğrenci not yazmadığı için hiçbir yerde "eksik"
// sayılmaz. Bu yüzden burada "not zorunlu" diyen tek bir yol yok; boş
// metin notu YAZMAZ, SİLER.
// ============================================================

/** Gün düzeyindeki tarihlerin tek doğrulama yeri. */
function normalizeDayDate(value: unknown): string | null {
  if (typeof value !== 'string') return null
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null
}

/** Serbest metin için ortak sınır; not alanları roman değil bağlamdır. */
const MAX_NOTE_LENGTH = 2000

function normalizeText(value: unknown, max = MAX_NOTE_LENGTH): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed.length > max) return null
  return trimmed
}

/**
 * Tarihin aktif akışın penceresinde olduğunu doğrular.
 *
 * `setPlanDateAction`'daki kontrolün aynısı ve aynı sebeple SUNUCUDA:
 * istemciye güvenilseydi öğrenci haftanın dışına yazıp kendi ekranında
 * haftayı boş gösterebilirdi.
 */
async function assertDateInActiveFlow(
  db: SupabaseClient,
  ctx: StudentCtx,
  date: string
): Promise<{ error: string } | null> {
  const { data: flow } = await db
    .from('weekly_flows')
    .select('starts_at, due_at')
    .eq('student_id', ctx.studentId)
    .eq('workspace_id', ctx.workspaceId)
    .eq('status', 'active')
    .maybeSingle()

  if (!flow) return { error: 'Şu an açık bir çalışma haftan yok.' }

  const firstDay = localDateString(new Date(flow.starts_at as string))
  const lastDay = localDateString(new Date(flow.due_at as string))

  // YYYY-MM-DD karşılaştırması doğrudan tarih karşılaştırmasıdır.
  if (date < firstDay || date > lastDay) return { error: 'Bu gün çalışma haftanın dışında.' }
  return null
}

/**
 * Günün akademik notunu yazar; boş metin notu siler.
 *
 * GÜN BAŞINA TEK NOT (101): aynı güne ikinci kez yazmak öncekini
 * günceller. Gün notu bir günlük defteri değil, o günün bağlamı.
 */
export async function setDayNote(db: SupabaseClient, ctx: StudentCtx, date: string, text: string): Promise<HaftamResult> {
  const day = normalizeDayDate(date)
  if (!day) return { error: 'Geçersiz tarih.' }

  const window = await assertDateInActiveFlow(db, ctx, day)
  if (window) return window

  const note = normalizeText(text)

  // BOŞ METİN = SİLME. Öğrenciye ayrı bir "notu sil" düğmesi öğretmek
  // yerine, alanı boşaltmak zaten o anlama geliyor.
  if (note === null) {
    const { error } = await db
      .from('student_day_notes')
      .delete()
      .eq('student_id', ctx.studentId)
      .eq('note_date', day)

    if (error) return { error: dbErrorToTr(error.message) }
    return { success: true }
  }

  const { error } = await db
    .from('student_day_notes')
    .upsert(
      {
        workspace_id: ctx.workspaceId,
        student_id: ctx.studentId,
        note_date: day,
        note_text: note,
      },
      { onConflict: 'student_id,note_date' }
    )

  if (error) return { error: dbErrorToTr(error.message) }

  return { success: true }
}

/**
 * Çalışmaya özel akademik not (§12); boş metin notu siler.
 *
 * "Öğretmene gönder" diye bir adım YOK: notun resmî çalışma alanına
 * yazılmış olması zaten paylaşılmış olması demek.
 */
export async function setItemNote(db: SupabaseClient, ctx: StudentCtx, homeworkItemId: string, text: string): Promise<HaftamResult> {
  const parsed = uuidSchema.safeParse(homeworkItemId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }

  const note = normalizeText(text)

  if (note === null) {
    const { error } = await db
      .from('homework_item_notes')
      .delete()
      .eq('homework_item_id', parsed.data)
      .eq('student_id', ctx.studentId)

    if (error) return { error: dbErrorToTr(error.message) }
    return { success: true }
  }

  // Çalışmanın gerçekten bu öğrenciye ait olduğunu şema değil bu kontrol
  // söyler: `homework_item_notes` yalnız notun sahibini doğruluyor, notun
  // BAĞLANDIĞI çalışmayı değil. Aksi hâlde öğrenci başkasının çalışma
  // satırına not iliştirebilirdi.
  const { data: item } = await db
    .from('homework_items')
    .select('id, homework_batches!inner(student_id)')
    .eq('id', parsed.data)
    .eq('workspace_id', ctx.workspaceId)
    .maybeSingle()

  if (!item) return { error: 'Çalışma bulunamadı.' }

  const { error } = await db
    .from('homework_item_notes')
    .upsert(
      {
        workspace_id: ctx.workspaceId,
        student_id: ctx.studentId,
        homework_item_id: parsed.data,
        note_text: note,
      },
      { onConflict: 'homework_item_id' }
    )

  if (error) return { error: dbErrorToTr(error.message) }

  return { success: true }
}

/**
 * Kişisel ajandaya madde ekler (§14).
 *
 * BU VERİ ÖĞRETMENE VE VELİYE GÖRÜNMEZ ve hiçbir akademik istatistiğe
 * girmez. Koruma 101'deki RLS'te: o tablo için öğretmen/veli politikası
 * yazılmadı.
 */
/**
 * `opts.id` (istemci UUID'si) verilirse madde O kimlikle açılır; aynı
 * kimlikle tekrar çağrı KOPYA AÇMAZ (23505 = zaten eklendi). Mobil
 * çevrimdışı kuyruk buna dayanır; işaretle/sil de aynı kimliği kullanır.
 */
export async function addPersonalItem(
  db: SupabaseClient,
  ctx: StudentCtx,
  date: string,
  title: string,
  opts: { id?: string } = {}
): Promise<HaftamResult> {
  if (opts.id !== undefined && !uuidSchema.safeParse(opts.id).success) return { error: 'Geçersiz madde kimliği.' }
  const day = normalizeDayDate(date)
  if (!day) return { error: 'Geçersiz tarih.' }

  const window = await assertDateInActiveFlow(db, ctx, day)
  if (window) return window

  const text = normalizeText(title, 200)
  if (text === null) return { error: 'Madde metni boş olamaz.' }

  // Sıra: günün sonuna eklenir. Öğrencinin yazdığı sıra, onun için
  // anlamlı olan tek sıradır; sistem kendiliğinden yeniden sıralamaz.
  const { data: last } = await db
    .from('student_personal_items')
    .select('order_index')
    .eq('student_id', ctx.studentId)
    .eq('item_date', day)
    .order('order_index', { ascending: false })
    .limit(1)
    .maybeSingle()

  const { error } = await db.from('student_personal_items').insert({
    ...(opts.id ? { id: opts.id } : {}),
    workspace_id: ctx.workspaceId,
    student_id: ctx.studentId,
    item_date: day,
    title: text,
    order_index: ((last?.order_index as number | undefined) ?? 0) + 1,
  })

  if (error?.code === '23505' && opts.id) return { success: true }
  if (error) return { error: dbErrorToTr(error.message) }

  return { success: true }
}

/** Kişisel maddeyi işaretler / işareti kaldırır (§14). */
export async function togglePersonalItem(db: SupabaseClient, ctx: StudentCtx, itemId: string, done: boolean): Promise<HaftamResult> {
  const parsed = uuidSchema.safeParse(itemId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }

  const { error } = await db
    .from('student_personal_items')
    .update({ done })
    .eq('id', parsed.data)
    .eq('student_id', ctx.studentId)

  if (error) return { error: dbErrorToTr(error.message) }

  return { success: true }
}

/** Kişisel maddeyi siler (§14). */
export async function deletePersonalItem(db: SupabaseClient, ctx: StudentCtx, itemId: string): Promise<HaftamResult> {
  const parsed = uuidSchema.safeParse(itemId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }

  const { error } = await db
    .from('student_personal_items')
    .delete()
    .eq('id', parsed.data)
    .eq('student_id', ctx.studentId)

  if (error) return { error: dbErrorToTr(error.message) }

  return { success: true }
}

// ============================================================
// AKADEMİK GÖREVLER — öğrenci tarafı (M1.0-03 §7-§8, 148)
//
// Tamamlandı tiki öğrencinin BEYANIDIR; öğretmen onayı yoktur. Güne
// yerleştirmek yalnız `planned_for_date`'i değiştirir, teslimi değil.
// Yetki kuralları (öğretmen görevi silinemez, takibe alınan kendi görevi
// silinemez) RPC'de.
// ============================================================

/** Görevi bir güne koyar; null → havuza geri döner. */
export async function setTaskPlanDate(db: SupabaseClient, ctx: StudentCtx, taskId: string, date: string | null): Promise<HaftamResult> {
  const parsed = uuidSchema.safeParse(taskId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const planDate = date === null || date === '' ? null : normalizeDayDate(date)
  if (date !== null && date !== '' && planDate === null) return { error: 'Geçersiz tarih.' }

  if (planDate !== null) {
    const window = await assertDateInActiveFlow(db, ctx, planDate)
    if (window) return window
  }
  const { error } = await db.rpc('set_academic_task_plan_date', { p_task_id: parsed.data, p_date: planDate })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}

export async function setTaskDone(db: SupabaseClient, taskId: string, done: boolean): Promise<HaftamResult> {
  const parsed = uuidSchema.safeParse(taskId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db.rpc('set_academic_task_done', { p_task_id: parsed.data, p_done: done === true })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}

export async function toggleChecklistItem(db: SupabaseClient, itemId: string, done: boolean): Promise<HaftamResult> {
  const parsed = uuidSchema.safeParse(itemId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db.rpc('toggle_checklist_item', { p_item_id: parsed.data, p_done: done === true })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}

/** Süre hedefi: haftalık toplam dakika (85/120). */
export async function setTaskMinutes(db: SupabaseClient, taskId: string, minutes: number): Promise<HaftamResult> {
  const parsed = uuidSchema.safeParse(taskId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 6000) return { error: 'Geçerli bir dakika gir.' }
  const { error } = await db.rpc('set_academic_task_minutes', { p_task_id: parsed.data, p_minutes: minutes })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}

/** Çalışma sayacı süre görevinden başlatıldıysa dakika toplama eklenir (geri alınca düşer). */
export async function addTaskMinutes(db: SupabaseClient, taskId: string, delta: number): Promise<HaftamResult> {
  const { data, error } = await db.from('academic_tasks').select('done_minutes').eq('id', taskId).maybeSingle()
  if (error) return { error: dbErrorToTr(error.message) }
  if (!data) return { success: true }
  return setTaskMinutes(db, taskId, Math.max(0, Number(data.done_minutes ?? 0) + delta))
}

/**
 * Öğrencinin kendi çalışması: "[+ Çalışma ekle…]" (§8). Tarihsiz ve açık
 * doğar; tek uygun ders varsa istemci otomatik eşler, yoksa ders sorar.
 */
export async function addOwnTask(db: SupabaseClient, ctx: StudentCtx, input: {
  scopeId: string
  kind: 'gorev' | 'checklist' | 'sure'
  title: string
  targetMinutes?: number | null
  checklist?: string[]
  /** Çalışmanın konacağı gün; haftanın dışındaysa günsüz kalır. */
  plannedForDate?: string | null
}): Promise<HaftamResult> {
  const scope = uuidSchema.safeParse(input.scopeId)
  if (!scope.success) return { error: 'Ders seç.' }
  const title = (input.title ?? '').trim()
  if (!title || title.length > 300) return { error: 'Çalışma metni 1-300 karakter olmalı.' }
  if (!['gorev', 'checklist', 'sure'].includes(input.kind)) return { error: 'Geçersiz tür.' }
  if (input.kind === 'sure' && !(input.targetMinutes && input.targetMinutes > 0)) {
    return { error: 'Süre için dakika gir.' }
  }

  const { data: id, error } = await db.rpc('create_academic_task', {
    p_student_id: ctx.studentId,
    p_scope_id: scope.data,
    p_kind: input.kind,
    p_title: title,
    p_target_minutes: input.kind === 'sure' ? input.targetMinutes : null,
    p_checklist: input.kind === 'checklist' ? (input.checklist ?? []).slice(0, 30) : null,
    p_undated: true,
    p_due_at: null,
    p_publish: false,
  })
  if (error) return { error: dbErrorToTr(error.message) }
  // Çalışma eklendi; güne konamaması eklemeyi başarısız saymaz.
  if (input.plannedForDate && typeof id === 'string') await setTaskPlanDate(db, ctx, id, input.plannedForDate)
  return { success: true }
}

export async function updateOwnTask(db: SupabaseClient, taskId: string, title: string): Promise<HaftamResult> {
  const parsed = uuidSchema.safeParse(taskId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const text = (title ?? '').trim()
  if (!text || text.length > 300) return { error: 'Çalışma metni 1-300 karakter olmalı.' }
  const { error } = await db.rpc('update_academic_task', {
    p_task_id: parsed.data,
    p_title: text,
    p_target_minutes: null,
    p_undated: null,
    p_due_at: null,
    p_clear_due: false,
  })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}

export async function deleteOwnTask(db: SupabaseClient, taskId: string): Promise<HaftamResult> {
  const parsed = uuidSchema.safeParse(taskId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db.rpc('delete_academic_task', { p_task_id: parsed.data })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}
