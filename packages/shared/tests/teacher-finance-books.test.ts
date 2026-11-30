import { expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { addPayment, deletePaymentNotice, FINANCE_DENIED } from '../src/services/teacher-finance'
import { assignBook } from '../src/services/teacher-books'
import { toCsv } from '../src/book-export'

const ID = '11111111-1111-4111-8111-111111111111'

it('finans yazması yalnız sahip (066); tutar kuruş ve pozitif', async () => {
  const rpc = vi.fn().mockResolvedValue({ error: null })
  const db = { rpc } as unknown as SupabaseClient
  const input = { studentId: ID, paidOn: '2026-11-30', amountKurus: 125000, method: 'havale' as const }
  expect(await addPayment(db, { role: 'teacher' }, input)).toEqual({ error: FINANCE_DENIED })
  expect(await deletePaymentNotice(db, { role: 'teacher' }, ID)).toEqual({ error: FINANCE_DENIED })
  expect(rpc).not.toHaveBeenCalled()
  expect((await addPayment(db, { role: 'owner' }, { ...input, amountKurus: 0 })).error).toBe('Tutar sıfırdan büyük olmalı.')
  expect(await addPayment(db, { role: 'owner' }, { ...input, appliesToMonth: '2026-11' })).toEqual({ success: true })
  expect(rpc).toHaveBeenCalledWith('add_finance_payment_v2', expect.objectContaining({ p_amount_kurus: 125000, p_applies_to_month: '2026-11-01', p_account: null }))
})

it('kitap atama aktif dönem yoksa RPC çağırmaz', async () => {
  const rpc = vi.fn()
  const chain = { select: () => chain, eq: () => chain, maybeSingle: async () => ({ data: null }) }
  const db = { rpc, from: () => chain } as unknown as SupabaseClient
  expect(await assignBook(db, { workspaceId: ID }, { studentId: ID, bookId: ID, scopeId: null })).toEqual({ error: 'Aktif dönem bulunamadı' })
  expect(rpc).not.toHaveBeenCalled()
})

it('kitap yedeği: formül enjeksiyonu hücrede metne sabitlenir', () => {
  const csv = toCsv([
    {
      id: 'b',
      title: '=HYPERLINK("x")',
      subject: 'Mat',
      publisher: null,
      level_exam: null,
      exam_type: null,
      edition_year: null,
      tracking_mode: 'test',
      video_mode: 'none',
      video_url: null,
      description: null,
      status: 'active',
      book_sections: [],
    },
  ])
  expect(csv.split('\n')[1]).toContain(`"'=HYPERLINK(""x"")"`)
})
