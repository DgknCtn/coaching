import { expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createPaymentNotice } from '../src/services/parent'
import { parentTempoSentence } from '../src/plan-pace'

const ID = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'

it('veli yalnız bağlı olduğu öğrenci için ödeme bildirebilir', async () => {
  const rpc = vi.fn().mockResolvedValue({ error: null })
  const db = { rpc } as unknown as SupabaseClient
  expect(await createPaymentNotice(db, [ID], OTHER, '2026-12-01')).toEqual({ error: 'Bu öğrenci size bağlı değil.' })
  expect(rpc).not.toHaveBeenCalled()
  expect(await createPaymentNotice(db, [ID], ID, '2026-12-01', ' not ')).toEqual({ success: true })
  expect(rpc).toHaveBeenCalledWith('create_payment_notice', { p_student_id: ID, p_month_start: '2026-12-01', p_note: 'not' })
})

it('tempo cümlesi: hedef tarihi yoksa tempo uydurulmaz; bitince tamamlandı', () => {
  expect(parentTempoSentence({ startDate: null, targetEndDate: null, totalUnits: 10, completedUnits: 4 }).sentence).toMatch(/kaldı\. Hedef tarihi belirlenmemiş\./)
  expect(parentTempoSentence({ startDate: null, targetEndDate: '2026-12-31', totalUnits: 10, completedUnits: 10 })).toEqual({ sentence: 'Bu kaynak tamamlandı.', tone: 'done' })
})
