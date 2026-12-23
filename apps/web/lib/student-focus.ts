import { cache } from 'react'
import { loadFocusReport } from '@iz/shared/focus'
import { todayDateString } from '@/lib/homework-status'
import { getTeacherContext } from '@/lib/workspace'

/** Üst şerit ve genel bakış aynı dökümü gösterir; istek başına bir kez okunur. */
export const loadStudentFocus = cache(async (studentId: string) => {
  const { supabase } = await getTeacherContext()
  return loadFocusReport(supabase, studentId, todayDateString())
})
