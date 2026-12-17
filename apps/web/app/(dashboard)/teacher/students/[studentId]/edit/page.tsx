import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTeacherContext } from '@/lib/workspace'
import { loadTeacherProfile } from '@iz/shared/services/teacher-students'
import { PageHeader } from '@/components/shared/page-header'
import { StudentForm } from '../../new/student-form'
import { ArchiveStudentCard } from './archive-student-card'

export const metadata: Metadata = { title: 'Düzenle' }

// Öğrenci düzenleme (R6-11).
//
// StudentForm `mode='edit'` desteğini zaten taşıyordu ve updateStudentAction
// da vardı; eksik olan tek şey bu route'tu. Bu yüzden R6-11'in yeni
// alanları (Hazırlık Programı, Çalışma Modeli) ve R6-07'nin notları
// öğrenci oluşturulduktan SONRA da düzenlenebilir hale geliyor.

export const dynamic = 'force-dynamic'

export default async function EditStudentPage({
  params,
}: {
  params: Promise<{ studentId: string }>
}) {
  const { studentId } = await params
  const { supabase, workspaceId } = await getTeacherContext()

  const { data: student } = await supabase
    .from('students')
    .select('id, full_name, email, phone, guardian_phone, grade_level, exam_type, lesson_type, status')
    .eq('id', studentId)
    .eq('workspace_id', workspaceId)
    .maybeSingle()

  // Arşivdeki öğrenci düzenlenmez; önce arşivden geri alınır (M1.0-01).
  if (!student || student.status === 'archived') notFound()
  // Revize 3.2 S4: öğretmene özel profil (198); yoksa boş form.
  const profile = await loadTeacherProfile(supabase, studentId)

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6 md:p-8">
      <PageHeader
        backHref={`/teacher/students/${studentId}`}
        title="Öğrenciyi düzenle"
        subtitle={student.full_name}
      />

      <StudentForm
        mode="edit"
        studentId={studentId}
        defaultValues={{
          fullName: student.full_name ?? '',
          email: student.email ?? '',
          phone: student.phone ?? '',
          guardianPhone: student.guardian_phone ?? '',
          gradeLevel: student.grade_level ?? '',
          examType: student.exam_type ?? '',
          lessonType: student.lesson_type ?? '',
          ...(profile ?? {}),
          guardianRelation: (profile?.guardianRelation ?? '') as '' | 'anne' | 'baba' | 'diger',
        }}
      />

      <ArchiveStudentCard studentId={studentId} fullName={student.full_name ?? ''} />
    </div>
  )
}
