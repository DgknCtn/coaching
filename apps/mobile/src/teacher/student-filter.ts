import type { TeacherStudentRow } from '@iz/shared/loaders/teacher-students'
import { STATUS_LABEL, type StudentStatus } from '@iz/shared/student-status'

// ÖĞRENCİ LİSTESİ FİLTRESİ (mobile-app-plan §5.2) — saf; ekran yalnız
// seçimleri tutar. Arama ve sıralama Türkçe (tr): "İ/ı" doğru eşleşir.
export type StudentView = 'active' | 'archived'
type Archived = { id: string; fullName: string; detail: string; archivedAt: string | null }
type Data = { rows: TeacherStudentRow[]; archived: Archived[] } | undefined

const STATUS_ORDER: StudentStatus[] = ['mudahale', 'geride', 'takip_et', 'yolunda']

export function filterStudents(
  data: Data,
  f: { search: string; tag: string | null; status: StudentStatus | null; exam: string | null; view: StudentView }
) {
  const needle = f.search.trim().toLocaleLowerCase('tr')
  const match = (name: string) => !needle || name.toLocaleLowerCase('tr').includes(needle)
  const all = data?.rows ?? []

  const rows = all
    .filter(r => match(r.student_full_name))
    .filter(r => !f.tag || r.tags.some(t => t.id === f.tag))
    .filter(r => !f.status || r.status === f.status)
    .filter(r => !f.exam || r.exam_type === f.exam)
    .sort((a, b) => a.student_full_name.localeCompare(b.student_full_name, 'tr'))

  const archived = (data?.archived ?? []).filter(a => match(a.fullName))

  // Yalnız listede gerçekten bulunan değerler çip olur (boş çip yok).
  const statusOptions = STATUS_ORDER.filter(s => all.some(r => r.status === s)).map(s => ({
    value: s,
    label: `${STATUS_LABEL[s]} (${all.filter(r => r.status === s).length})`,
  }))
  const examOptions = [...new Set(all.map(r => r.exam_type).filter((e): e is string => !!e))]
    .sort((a, b) => a.localeCompare(b, 'tr'))
    .map(e => ({ value: e, label: e }))

  return { rows, archived, statusOptions, examOptions }
}
