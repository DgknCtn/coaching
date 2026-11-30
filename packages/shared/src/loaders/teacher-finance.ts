import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '../fetch-all'
import { periodSummary, type PeriodSummary } from '../finance-ledger'
import { ACCRUAL_SELECT, PAYMENT_SELECT, mapAccrual, mapPayment, type AccrualRow, type PaymentRow } from './finance-rows'

// FİNANS (öğretmen, yalnız sahip) — web /teacher/finans ile AYNI satırlar ve
// aynı cari hesap fonksiyonları (finance-ledger): iki ekran iki ayrı
// toplam hesaplarsa "web'de 3.750, telefonda 5.000" sorusu doğar (EK-01).

export type FinanceStudentRow = { id: string; fullName: string; summary: PeriodSummary }

/** Bakiyesi olan / aktif öğrenciler; güncel borca göre büyükten küçüğe. */
export async function loadFinanceOverview(db: SupabaseClient, workspaceId: string, month: string): Promise<FinanceStudentRow[]> {
  // Aylık sabit dönem ücretleri tembel üretilir (141); idempotent.
  await db.rpc('ensure_period_accruals', { p_workspace_id: workspaceId })
  const [studentsRes, accrualRes, paymentRes] = await Promise.all([
    db.from('students').select('id, full_name, status').eq('workspace_id', workspaceId).order('full_name'),
    fetchAllRows((from, to) => db.from('finance_lessons').select(ACCRUAL_SELECT).eq('workspace_id', workspaceId).order('id').range(from, to)),
    fetchAllRows((from, to) => db.from('finance_payments').select(PAYMENT_SELECT).eq('workspace_id', workspaceId).order('id').range(from, to)),
  ])
  // Defter eksik okunursa bakiye YANLIŞ olur; hiç gösterilmez.
  if (studentsRes.error || accrualRes.error || paymentRes.error) throw new Error('Finans kayıtları okunamadı.')
  const accruals = accrualRes.data.map(r => mapAccrual(r as Record<string, unknown>))
  const payments = paymentRes.data.map(r => mapPayment(r as Record<string, unknown>))
  return ((studentsRes.data ?? []) as { id: string; full_name: string; status: string }[])
    .map(s => {
      const a = accruals.filter(x => x.studentId === s.id)
      const p = payments.filter(x => x.studentId === s.id)
      return { id: s.id, fullName: s.full_name, status: s.status, any: a.length + p.length > 0, summary: periodSummary(a, p, month) }
    })
    .filter(r => r.any && (r.status === 'active' || r.summary.currentBalanceKurus !== 0))
    .sort((x, y) => y.summary.currentBalanceKurus - x.summary.currentBalanceKurus)
    .map(({ id, fullName, summary }) => ({ id, fullName, summary }))
}

export type PaymentNoticeRow = { id: string; monthStart: string; status: 'pending' | 'confirmed' | 'rejected'; note: string | null; createdAt: string }

export type StudentFinance = {
  fullName: string
  summary: PeriodSummary
  accruals: AccrualRow[]
  payments: PaymentRow[]
  notices: PaymentNoticeRow[]
}

export async function loadStudentFinance(db: SupabaseClient, workspaceId: string, studentId: string, month: string): Promise<StudentFinance | null> {
  const { data: student } = await db.from('students').select('id, full_name').eq('id', studentId).eq('workspace_id', workspaceId).maybeSingle()
  if (!student) return null
  await db.rpc('ensure_period_accruals', { p_workspace_id: workspaceId })
  const [accrualRes, paymentRes, noticeRes] = await Promise.all([
    fetchAllRows((from, to) => db.from('finance_lessons').select(ACCRUAL_SELECT).eq('student_id', studentId).eq('workspace_id', workspaceId).order('id').range(from, to)),
    fetchAllRows((from, to) => db.from('finance_payments').select(PAYMENT_SELECT).eq('student_id', studentId).eq('workspace_id', workspaceId).order('id').range(from, to)),
    db
      .from('parent_payment_notices')
      .select('id, month_start, status, note, created_at')
      .eq('student_id', studentId)
      .eq('workspace_id', workspaceId)
      .order('month_start', { ascending: false })
      .limit(20),
  ])
  if (accrualRes.error || paymentRes.error) throw new Error('Finans kayıtları okunamadı.')
  const accruals = accrualRes.data.map(r => mapAccrual(r as Record<string, unknown>))
  const payments = paymentRes.data.map(r => mapPayment(r as Record<string, unknown>))
  const byDateDesc = (x: { date: string }, y: { date: string }) => y.date.localeCompare(x.date)
  return {
    fullName: student.full_name as string,
    summary: periodSummary(accruals, payments, month),
    accruals: [...accruals].sort(byDateDesc),
    payments: [...payments].sort(byDateDesc),
    notices: ((noticeRes.data ?? []) as Record<string, unknown>[]).map(n => ({
      id: n.id as string,
      monthStart: n.month_start as string,
      status: n.status as PaymentNoticeRow['status'],
      note: (n.note as string | null) ?? null,
      createdAt: n.created_at as string,
    })),
  }
}
