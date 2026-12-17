// AKADEMİK GÖREVLER — M1.0-03 (migration 148).
//
// Kitap, öğrencinin çalışma araçlarından yalnız biridir; ders akademik
// operasyonun konteyneridir. Kitap dışı iş üç türle taşınır:
//
//   gorev      "AYT Geometri — Tüm formülleri çıkar"     öğrenci tikler
//   checklist  "Kimya yazılısı — Redox / Asit-Baz"        alt maddeler
//   sure       "11. Sınıf Fizik — Bu hafta 120 dk"        85/120 dk
//
// Tamamlandı tiki öğrencinin BEYANIDIR; öğretmen onayı yoktur (§3). Asıl
// kontrol haftalık akademik takip görüşmesinde yapılır.
//
// SAF modül: veritabanı satırından ekran modeline, hızlı girişten türe.

export type AcademicTaskKind = 'gorev' | 'checklist' | 'sure'
export type AcademicTaskStatus = 'draft' | 'open' | 'done' | 'closed'

export const TASK_KIND_LABEL: Record<AcademicTaskKind, string> = {
  gorev: 'Görev',
  checklist: 'Checklist',
  sure: 'Süre hedefi',
}

export interface ChecklistItem {
  id: string
  title: string
  done: boolean
}

export interface AcademicTask {
  id: string
  studentId: string
  scopeId: string
  scopeName: string
  kind: AcademicTaskKind
  title: string
  targetMinutes: number | null
  doneMinutes: number
  createdByRole: 'teacher' | 'student'
  tracked: boolean
  status: AcademicTaskStatus
  dueAt: string | null
  undated: boolean
  weeklyFlowId: string | null
  originFlowId: string | null
  /** Bağlı olduğu Ödev Planı (156); planla yayımlanmamış eski görevlerde null. */
  planId: string | null
  plannedForDate: string | null
  completedAt: string | null
  checklist: ChecklistItem[]
}

export const TASK_SELECT =
  'id, student_id, scope_id, kind, title, target_minutes, done_minutes, created_by_role, tracked, status, due_at, undated, weekly_flow_id, origin_flow_id, plan_id, planned_for_date, completed_at'

export const CHECKLIST_SELECT = 'id, task_id, title, done, order_index'

type Row = Record<string, unknown>

export function mapTasks(
  rows: Row[],
  checklistRows: Row[],
  scopeNames: Map<string, string>
): AcademicTask[] {
  const items = new Map<string, (ChecklistItem & { order: number })[]>()
  for (const r of checklistRows) {
    const list = items.get(r.task_id as string) ?? []
    list.push({
      id: r.id as string,
      title: r.title as string,
      done: Boolean(r.done),
      order: Number(r.order_index ?? 0),
    })
    items.set(r.task_id as string, list)
  }
  return rows.map((r) => ({
    id: r.id as string,
    studentId: r.student_id as string,
    scopeId: r.scope_id as string,
    scopeName: scopeNames.get(r.scope_id as string) ?? 'Ders',
    kind: r.kind as AcademicTaskKind,
    title: r.title as string,
    targetMinutes: r.target_minutes == null ? null : Number(r.target_minutes),
    doneMinutes: Number(r.done_minutes ?? 0),
    createdByRole: r.created_by_role as 'teacher' | 'student',
    tracked: Boolean(r.tracked),
    status: r.status as AcademicTaskStatus,
    dueAt: (r.due_at as string | null) ?? null,
    undated: Boolean(r.undated),
    weeklyFlowId: (r.weekly_flow_id as string | null) ?? null,
    originFlowId: (r.origin_flow_id as string | null) ?? null,
    planId: (r.plan_id as string | null) ?? null,
    plannedForDate: (r.planned_for_date as string | null) ?? null,
    completedAt: (r.completed_at as string | null) ?? null,
    checklist: (items.get(r.id as string) ?? [])
      .sort((a, b) => a.order - b.order)
      .map(({ order: _order, ...rest }) => rest),
  }))
}

export function isTaskDone(task: Pick<AcademicTask, 'status'>): boolean {
  return task.status === 'done'
}

export function isTaskOpen(task: Pick<AcademicTask, 'status'>): boolean {
  return task.status === 'open'
}

/** Satırın sağındaki kısa durum: "85/120 dk", "1/3", "Tarihsiz", "Açık". */
export function taskProgressLabel(task: AcademicTask): string {
  if (task.kind === 'sure') return `${task.doneMinutes}/${task.targetMinutes ?? 0} dk`
  if (task.status === 'done') return 'Tamamlandı'
  if (task.status === 'closed') return 'Kapatıldı'
  if (task.kind === 'checklist' && task.checklist.length > 0) {
    return `${task.checklist.filter((i) => i.done).length}/${task.checklist.length}`
  }
  return task.undated ? 'Tarihsiz' : 'Açık'
}

// ============================================================
// HIZLI GİRİŞ — "Bir görev yaz ve Enter'a bas" (§3)
//
// Form yok; tür metinden çıkar:
//   "Bu hafta 120 dk"                    → süre hedefi (120)
//   "Kimya yazılısı: Redox / Asit-Baz"   → checklist (2 madde)
//   başka her şey                         → görev
// ============================================================

export interface QuickTask {
  kind: AcademicTaskKind
  title: string
  targetMinutes: number | null
  checklist: string[]
}

const MINUTES_RE = /(\d{1,4})\s*(?:dk|dakika|dak)\b\.?/iu

export function parseQuickTask(input: string): QuickTask | null {
  const text = input.replace(/\s+/g, ' ').trim()
  if (!text) return null

  const minutes = MINUTES_RE.exec(text)
  if (minutes) {
    const n = Number(minutes[1])
    if (n > 0 && n <= 6000) {
      const rest = text.replace(MINUTES_RE, '').replace(/[\s|·:-]+$/u, '').trim()
      return { kind: 'sure', title: rest || `Bu hafta ${n} dk`, targetMinutes: n, checklist: [] }
    }
  }

  const colon = text.indexOf(':')
  if (colon > 0) {
    const head = text.slice(0, colon).trim()
    const parts = text
      .slice(colon + 1)
      .split('/')
      .map((p) => p.trim())
      .filter(Boolean)
    if (head && parts.length >= 2) return { kind: 'checklist', title: head, targetMinutes: null, checklist: parts }
  }

  return { kind: 'gorev', title: text, targetMinutes: null, checklist: [] }
}

// ============================================================
// DERS GRUPLAMASI — Okul / Sınıf dersleri, TYT, AYT (§2)
// ============================================================

export type CourseGroupKey = 'okul' | 'tyt' | 'ayt' | 'diger'

export const COURSE_GROUP_LABEL: Record<CourseGroupKey, string> = {
  okul: 'Okul / Sınıf dersleri',
  tyt: 'TYT',
  ayt: 'AYT',
  diger: 'Diğer',
}

const COURSE_GROUP_ORDER: CourseGroupKey[] = ['okul', 'tyt', 'ayt', 'diger']

/** Seviye alanı boşsa addan okunur ("AYT Geometri", "11. Sınıf Fizik"). */
export function courseGroupOf(course: { name: string; levelExam: string | null }): CourseGroupKey {
  const level = (course.levelExam ?? '').trim()
  const name = course.name.trim().toLocaleUpperCase('tr')
  const probe = level ? level.toLocaleUpperCase('tr') : name
  if (/^(9|10|11|12)\.\s*SINIF/u.test(probe) || /SINIF/u.test(probe)) return 'okul'
  if (probe.startsWith('AYT') || probe.startsWith('2. AŞAMA')) return 'ayt'
  if (probe.startsWith('TYT') || probe.startsWith('1. AŞAMA')) return 'tyt'
  return 'diger'
}

export function groupCourses<T extends { name: string; levelExam: string | null }>(
  courses: T[]
): { key: CourseGroupKey; label: string; courses: T[] }[] {
  const by = new Map<CourseGroupKey, T[]>()
  for (const c of courses) {
    const k = courseGroupOf(c)
    by.set(k, [...(by.get(k) ?? []), c])
  }
  return COURSE_GROUP_ORDER.filter((k) => by.has(k)).map((k) => ({
    key: k,
    label: COURSE_GROUP_LABEL[k],
    courses: by.get(k)!,
  }))
}

/**
 * Ders kartı özeti: "5 kaynak · 2 aktif · 2 açık görev · 85/120 dk" (§2).
 * Revize 3.2 S3: eskiden bekleyenleri de "aktif" sayıyordu ("5 aktif
 * kaynak" — 3'ü Bekliyor). `resources` sayısı verilirse aktif ayrı yazılır.
 */
export function courseSummaryLine(resources: number | { total: number; active: number }, tasks: AcademicTask[]): string {
  const r = typeof resources === 'number' ? { total: resources, active: resources } : resources
  const parts = [resourceCountLabel(r.total, r.active)]
  const open = tasks.filter((t) => t.status === 'open' && t.kind !== 'sure')
  const undated = open.filter((t) => t.undated)
  if (open.length > 0) {
    parts.push(
      undated.length === open.length
        ? `${open.length} tarihsiz açık görev`
        : `${open.length} açık görev`
    )
  }
  for (const t of tasks.filter((x) => x.kind === 'sure' && x.status !== 'draft' && x.status !== 'closed')) {
    parts.push(`${t.doneMinutes}/${t.targetMinutes ?? 0} dk`)
  }
  return parts.join(' · ')
}

/** Taslak sepet özeti — farklı birimler tek toplamda birleşmez (§5). */
export function planSummary(bookUnits: number, tasks: AcademicTask[]) {
  const nonTime = tasks.filter((t) => t.kind !== 'sure')
  const minutes = tasks.filter((t) => t.kind === 'sure').reduce((n, t) => n + (t.targetMinutes ?? 0), 0)
  return { bookUnits, taskCount: nonTime.length, minutes }
}

// ============================================================
// DERS DÜZENİ — iki sütun, öğrenciye özel (Revize 3.2 S1/S2)
// ============================================================
// Dersler sekmesi ve Kaynak Planı AYNI düzeni kullanır. Sütunlar TYT/AYT'ye
// ayrılmış değildir: öğretmen her dersi istediği sütuna ve sıraya koyar.
//
// Öğretmen hiç dokunmadıysa (hiçbir derste konum yok) başlangıç düzeni:
//   * TYT/AYT ayrımı VARSA: TYT solda, AYT sağda; her sütunda Matematik
//     en üstte, kalanı alfabetik. Okul/diğer dersler sırayla kısa sütunun
//     sonuna.
//   * Ayrım YOKSA bugünkü düzen: grup sırası (okul, diğer) içinde
//     alfabetik, iki sütuna sırayla (soldan sağa okunan ızgara ile aynı).
// Öğretmen düzenledikten sonra KONUMU OLMAYAN (yeni eklenen) ders kısa
// sütunun sonuna gelir; var olan düzen bozulmaz.

export type LayoutCourse = { scopeId: string; name: string; levelExam: string | null; layoutCol?: number | null; layoutPos?: number | null }
export type CourseColumns<T> = { left: T[]; right: T[] }

const trCompare = (a: string, b: string) => a.localeCompare(b, 'tr')
const isMath = (name: string) => /MATEMAT/u.test(name.toLocaleUpperCase('tr'))
const mathFirst = <T extends LayoutCourse>(a: T, b: T) => Number(isMath(b.name)) - Number(isMath(a.name)) || trCompare(a.name, b.name)

function appendToShorter<T>(cols: CourseColumns<T>, items: T[]) {
  for (const it of items) (cols.left.length <= cols.right.length ? cols.left : cols.right).push(it)
}

export function courseLayout<T extends LayoutCourse>(courses: T[]): CourseColumns<T> {
  const arranged = courses.some(c => c.layoutPos != null)
  if (arranged) {
    const placed = courses.filter(c => c.layoutPos != null && (c.layoutCol === 0 || c.layoutCol === 1))
    const byPos = (a: T, b: T) => (a.layoutPos ?? 0) - (b.layoutPos ?? 0) || trCompare(a.name, b.name)
    const cols: CourseColumns<T> = {
      left: placed.filter(c => c.layoutCol === 0).sort(byPos),
      right: placed.filter(c => c.layoutCol === 1).sort(byPos),
    }
    appendToShorter(cols, courses.filter(c => !placed.includes(c)).sort((a, b) => trCompare(a.name, b.name)))
    return cols
  }

  const groups = groupCourses([...courses].sort((a, b) => trCompare(a.name, b.name)))
  const has = (k: CourseGroupKey) => groups.some(g => g.key === k)
  if (has('tyt') || has('ayt')) {
    const of = (k: CourseGroupKey) => (groups.find(g => g.key === k)?.courses ?? []).slice().sort(mathFirst)
    const cols: CourseColumns<T> = { left: of('tyt'), right: of('ayt') }
    appendToShorter(cols, [...of('okul'), ...of('diger')])
    return cols
  }
  const flat = groups.flatMap(g => g.courses)
  return { left: flat.filter((_, i) => i % 2 === 0), right: flat.filter((_, i) => i % 2 === 1) }
}

/** Telefon / tek sütun: bir soldan, bir sağdan. */
export function interleaveColumns<T>(cols: CourseColumns<T>): T[] {
  const out: T[] = []
  for (let i = 0; i < Math.max(cols.left.length, cols.right.length); i++) {
    if (cols.left[i]) out.push(cols.left[i])
    if (cols.right[i]) out.push(cols.right[i])
  }
  return out
}

/** Ders kartı kaynak sayısı: "5 kaynak · 2 aktif" (Revize 3.2 S3). Bekleyenler toplamda, aktifte değil. */
export function resourceCountLabel(total: number, active: number): string {
  if (total === 0) return '0 kaynak'
  return `${total} kaynak · ${active} aktif`
}
