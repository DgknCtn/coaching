import type { AcademicTask } from '@iz/shared/academic-tasks'

// Haftam testlerinin ortak örnekleri.
export const weekWork = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  bookTitle: 'Limit Kitabı',
  subject: 'Matematik',
  sectionTitle: 'Türev',
  testTitle: `Test ${id}`,
  plannedForDate: '2026-12-01',
  submitted: false,
  approved: false,
  returned: false,
  lateAdded: false,
  bookId: 'b',
  sectionId: 's',
  note: null as string | null,
  teacherNote: null as string | null,
  ...extra,
})
export const weekCard = (extra: Record<string, unknown> = {}) => ({
  key: 'k',
  bookTitle: 'Limit Kitabı',
  subject: 'Matematik',
  sectionTitle: 'Türev',
  unitLabel: 'Test 1-2',
  works: [weekWork('1'), weekWork('2')],
  submitted: false,
  approved: false,
  hasReturned: false,
  lateAdded: false,
  ...extra,
})
export const weekDays = [
  { date: '2026-12-01', weekday: 2, delivered: 0, planned: 2, cards: [], dayNote: null, personalItems: [] },
  { date: '2026-12-02', weekday: 3, delivered: 0, planned: 0, cards: [], dayNote: null, personalItems: [] },
]
export const weekTask = (extra: Partial<AcademicTask> = {}): AcademicTask => ({
  id: 't1',
  studentId: 'stu-1',
  scopeId: 'sc',
  scopeName: 'Coğrafya',
  kind: 'gorev',
  title: 'Okul notlarını tekrar et',
  targetMinutes: null,
  doneMinutes: 0,
  createdByRole: 'teacher',
  tracked: false,
  status: 'open',
  dueAt: null,
  undated: false,
  weeklyFlowId: 'f',
  originFlowId: null,
  planId: null,
  plannedForDate: '2026-12-01',
  completedAt: null,
  checklist: [],
  ...extra,
})
