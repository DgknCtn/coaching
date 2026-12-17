// Yönetim RPC dönüş tipleri (124). Tek yerde: sayfalar aynı şekli okur.

export interface UserCounts {
  teachers: number
  students: number
  students_with_account: number
  parents: number
  active_teachers_7d: number
  active_teachers_30d: number
  active_students_7d: number
  active_students_30d: number
  active_parents_7d: number
  active_parents_30d: number
  new_workspaces_30d: number
}

export interface DayRow {
  day: string
  new_workspaces: number
  active_users: number
  logins: number
  failed_logins: number
  homework_published: number
  approvals: number
  submissions: number
  sessions_done: number
  revenue_kurus: number
}

export interface Overview {
  total_workspaces: number
  trial_workspaces: number
  licensed_workspaces: number
  total_students: number
  open_tickets: number
  revenue_kurus: number
  pending_kurus: number
  expiring_trials: number
  awaiting_payment: number
  at_student_limit: number
  unmatched_orders: number
}

export interface SystemStatus {
  db_bytes: number
  tables: { name: string; bytes: number; rows: number }[]
  cron: { job: string; started_at: string; ok: boolean | null; affected: number | null; error: string | null }[]
  purge_overdue: number
  deletion_pending: number
  deletion_due: number
  pin_locked: number
  rate_limit_rows: number
}

/** admin_teacher_activity (124) — öğretmen adıyla. */
export interface TeacherActivity {
  profile_id: string
  teacher_name: string | null
  teacher_email: string | null
  workspace_id: string
  workspace_name: string
  last_login_at: string | null
  logins: number
  homework_published: number
  approvals: number
  sessions_marked: number
  active_students: number
}

/** admin_feature_usage (124) — eylem türü; detail yok. */
export interface FeatureUsage {
  action: string
  total: number
  workspaces: number
  last_at: string
}

/** admin_revenue (124) — tutarlar kuruş. */
export interface Revenue {
  monthly: { month: string; kurus: number; orders: number }[]
  active_licenses: number
  licensed_students: number
  expiring: {
    workspace_id: string
    workspace_name: string
    kind: 'license' | 'trial'
    ends_at: string
    student_count: number | null
  }[]
  failed: {
    order_id: string
    workspace_id: string
    workspace_name: string
    kurus: number
    reason: string | null
    at: string
  }[]
  pending: {
    order_id: string
    workspace_id: string
    workspace_name: string
    kurus: number
    created_at: string
    has_token: boolean
  }[]
}

const monthFormatter = new Intl.DateTimeFormat('tr-TR', { month: 'short', year: '2-digit', timeZone: 'UTC' })

/** "2026-09" → "Eyl 26" */
export function monthLabel(yyyyMm: string): string {
  return monthFormatter.format(new Date(`${yyyyMm}-01T00:00:00Z`))
}

/** admin_workspace_activity (124) — öğretmenler adıyla, öğrenci/veli yalnız sayı. */
export interface WorkspaceActivity {
  daily: { day: string; published: number; submitted: number; approved: number }[]
  teachers: { name: string | null; email: string | null; role: string; last_login_at: string | null }[]
  counts: {
    students: number
    students_with_account: number
    parents: number
    active_students_7d: number
    open_interventions: number
  }
  actions: { action: string; total: number }[]
  failed_orders: { kurus: number; reason: string | null; at: string }[]
}

/** admin_list_workspaces (060/062/126) — müşteri listesi satırı. */
export interface WorkspaceRow {
  workspace_id: string
  workspace_name: string
  owner_name: string | null
  owner_email: string | null
  created_at: string
  plan: string
  status: string
  active_students: number
  student_limit: number | null
  trial_ends_at: string | null
  license_ends_at: string | null
  total_paid_kurus: number
  partner_code: string | null
  // 062:
  license_student_count: number | null
  license_months: number | null
  last_activity_at: string | null
  pending_order_kurus: number
  // 126:
  teacher_last_login_at: string | null
  homework_7d: number
  active_students_7d: number
}

/** admin_workspace_detail (124) — müşteri 360°; öğrenci verisi yok, yalnız sayılar. */
export interface WorkspaceDetail {
  workspace: {
    id: string
    name: string
    type: string
    status: string
    plan: string
    created_at: string
    trial_ends_at: string | null
    student_limit: number | null
    active_students: number
    last_activity_at: string | null
  }
  owner: { name: string | null; email: string | null }
  license: {
    student_count: number
    starts_at: string
    ends_at: string
    status: string
  } | null
  partner: { code: string; name: string } | null
  totals: { paid_kurus: number; pending_kurus: number; open_tickets: number }
  orders: {
    id: string
    student_count: number
    months: number
    gross_kurus: number
    status: string
    created_at: string
    paid_at: string | null
  }[]
}

/** admin_list_actions (128) — yönetim kaydı satırı. */
export interface AdminActionRow {
  id: string
  created_at: string
  actor_name: string | null
  action: string
  reason: string
}

/** admin_list_users (060/124) — hesap satırı. */
export interface AdminAccountRow {
  profile_id: string
  full_name: string | null
  email: string | null
  roles: string[]
  owned_workspaces: number
  is_platform_admin: boolean
  is_partner: boolean
  created_at: string
  last_sign_in_at: string | null
}

/** admin_list_tickets (060) — destek talebi satırı. */
export interface AdminTicketRow {
  ticket_id: string
  workspace_name: string
  opened_by: string | null
  subject: string
  category: string
  status: string
  priority: string
  message_count: number
  last_message_at: string
  created_at: string
}

/** admin_ticket_messages (060) — yazışma. */
export interface AdminTicketMessage {
  author_name: string | null
  body: string
  is_staff: boolean
  created_at: string
}

/** admin_support_metrics (124) — son N günün destek özeti. */
export interface SupportMetrics {
  tickets: number
  answered: number
  median_first_reply_hours: number | null
  by_category: Record<string, number>
}

/** admin_auth_events (110) — giriş/çıkış olayı. */
export interface AuthEventRow {
  id: string
  created_at: string
  event_type: string
  actor_name: string | null
  profile_id: string | null
  workspace_id: string | null
  workspace_name: string | null
  ip: string | null
  country: string | null
  city: string | null
  user_agent: string | null
  detail: Record<string, unknown>
  toplam: number
}

/** admin_auth_suspicious (110) — çok hesap deneyen kaynaklar. */
export interface SuspiciousRow {
  ip_hash: string
  ornek_ip: string | null
  hesap_sayisi: number
  basarisiz: number
  engellenen: number
  basarili: number
  ulkeler: string | null
  son_olay: string
}

/** admin_auth_summary (110) — son N saatin giriş özeti. */
export interface AuthSummaryRow {
  basarili: number
  basarisiz: number
  engellenen: number
  farkli_hesap: number
  farkli_kaynak: number
  temizlenecek_ip: number
}

/** admin_list_partners (129/180) — tutarlar kuruş. */
export interface PartnerRow {
  partner_id: string
  code: string
  name: string
  email: string | null
  commission_rate: number
  customer_discount_rate: number
  status: string
  referral_count: number
  paying_count: number
  total_kurus: number
  unpaid_kurus: number
  /** 14 günlük iade süresi dolmuş, ödenebilir (180). */
  payable_kurus: number
}

/** admin_deletion_queue (KVKK/Apple 5.1.1(v)) — silme talepleri. */
export interface DeletionRow {
  request_id: string
  workspace_id: string
  workspace_name: string
  scope: 'workspace' | 'student' | 'member'
  requested_by_name: string | null
  status: 'pending' | 'cancelled' | 'completed'
  execute_after: string
  created_at: string
}

const dayFormatter = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** "2026-09-27" → "27 Eyl" (gün zaten yerel gün olarak geliyor). */
export function dayLabel(isoDay: string): string {
  return dayFormatter.format(new Date(`${isoDay}T00:00:00Z`))
}

/** 1,2 GB / 340 MB / 12 kB */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} MB`
  return `${Math.round(bytes / 1024).toLocaleString('tr-TR')} kB`
}
