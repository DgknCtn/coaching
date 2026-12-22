import type { TeacherStudentRow } from '@iz/shared/loaders/teacher-students'
import { filterStudents } from '@/teacher/student-filter'

const row = (name: string, extra: Partial<TeacherStudentRow> = {}): TeacherStudentRow => ({
  student_id: name,
  student_full_name: name,
  exam_type: null,
  grade_level: null,
  weeklyTotal: 0,
  weeklySubmitted: 0,
  overdue: 0,
  completion: null,
  status: 'yolunda',
  signals: [],
  tags: [],
  ...extra,
})

const data = {
  rows: [
    row('Zeynep', { exam_type: 'YKS', status: 'geride' }),
    row('İlayda', { exam_type: 'LGS', tags: [{ id: 't1', name: 'Hafta sonu' } as never] }),
    row('Çağan', { exam_type: 'YKS', status: 'mudahale' }),
  ],
  archived: [{ id: 'a1', fullName: 'Ilgın Arşiv', detail: '', archivedAt: null }],
}
const none = { search: '', tag: null, status: null, exam: null, view: 'active' as const }

test('Türkçe sıralama ve İ/i duyarlı arama', () => {
  expect(filterStudents(data, none).rows.map(r => r.student_full_name)).toEqual(['Çağan', 'İlayda', 'Zeynep'])
  expect(filterStudents(data, { ...none, search: 'ilay' }).rows.map(r => r.student_id)).toEqual(['İlayda'])
  // "ı" ile aranınca "I" ile başlayan arşivli bulunur, "İ" ile başlayan aktif bulunmaz.
  const r = filterStudents(data, { ...none, search: 'ılg' })
  expect(r.archived.map(a => a.id)).toEqual(['a1'])
  expect(r.rows).toHaveLength(0)
})

test('durum, sınav ve etiket filtreleri birlikte', () => {
  expect(filterStudents(data, { ...none, exam: 'YKS' }).rows.map(r => r.student_id)).toEqual(['Çağan', 'Zeynep'])
  expect(filterStudents(data, { ...none, exam: 'YKS', status: 'geride' }).rows.map(r => r.student_id)).toEqual(['Zeynep'])
  expect(filterStudents(data, { ...none, tag: 't1' }).rows.map(r => r.student_id)).toEqual(['İlayda'])
})

test('çipler yalnız var olan değerlerden, öncelik sırasıyla ve sayılı', () => {
  const f = filterStudents(data, none)
  expect(f.statusOptions.map(o => o.value)).toEqual(['mudahale', 'geride', 'yolunda'])
  expect(f.statusOptions[2].label).toMatch(/\(1\)$/)
  expect(f.examOptions.map(o => o.value)).toEqual(['LGS', 'YKS'])
})

test('onay bekleyen ve plansız öğrenciler de süzülür', () => {
  const rows = [row('A', { status: 'plan_yok' }), row('B', { status: 'onay_bekliyor' }), row('C', { status: 'takip_et' }), row('D', { status: 'mudahale' })]
  const f = filterStudents({ rows, archived: [] }, none)
  expect(f.statusOptions.map(o => o.label)).toEqual(['Müdahale Gerekli (1)', 'Onayınızı bekliyor (1)', 'Plan yok (1)', 'Takip Et (1)'])
})

test('veri yokken boş', () => {
  expect(filterStudents(undefined, none)).toEqual({ rows: [], archived: [], statusOptions: [], examOptions: [] })
})
