'use server'

import { getTeacherContext } from '@/lib/workspace'
import { generateStudentSummary, type SummaryResult } from '@/lib/ai/summary-core'
import type { SummaryKind } from '@/lib/ai/student-week'

// Mantık lib/ai/summary-core.ts'te; mobil uç aynı çekirdeği kullanır.

export async function generateStudentSummaryAction(studentId: string, kind: SummaryKind): Promise<SummaryResult> {
  const { supabase, workspaceId } = await getTeacherContext()
  return generateStudentSummary(supabase, { workspaceId }, studentId, kind)
}

export async function acceptAiDisclosureAction(): Promise<{ error?: string }> {
  const { supabase } = await getTeacherContext()
  const { error } = await supabase.rpc('accept_ai_disclosure')
  if (error) return { error: 'Onay kaydedilemedi; tekrar deneyin.' }
  return {}
}
