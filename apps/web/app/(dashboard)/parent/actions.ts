'use server'

import { revalidatePath } from 'next/cache'
import { getParentContext } from '@/lib/workspace'
import { createPaymentNotice } from '@iz/shared/services/parent'

// "Ödeme yaptım" bildirimi — mantık @iz/shared/services/parent'ta; mobil
// aynı servisi kullanır.
export async function createPaymentNoticeAction(studentId: string, monthStart: string, note?: string) {
  const { supabase, linkedStudents } = await getParentContext()
  const result = await createPaymentNotice(
    supabase,
    linkedStudents.map(l => l.students.id),
    studentId,
    monthStart,
    note
  )
  if (result.success) revalidatePath('/parent')
  return result
}
