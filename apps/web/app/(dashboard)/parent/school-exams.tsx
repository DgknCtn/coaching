import type { StudentExam } from '@iz/shared/loaders/student-exams'
import type { CurriculumTable as Table } from '@iz/shared/exam-curriculum-table'
import { formatDateTr } from '@/lib/format'
import { CurriculumTable } from '@/app/(dashboard)/teacher/students/[studentId]/sinavlar/curriculum-table'

// VELİ · OKUL SINAVLARI (191). Öğretmenin gördüğü sonuç tablosunun salt
// okunur hâli: sonuç geldiği düzeyde, sayılar yan yana; yorum yok.
// Değerlendirmeyi öğretmen ve veli yapar (Müfredat Mantığı).

const fmt = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })

export function ParentSchoolExams({
  exams,
}: {
  exams: { exam: StudentExam; table: Table | null; courseName?: string }[]
}) {
  return (
    <div className="space-y-6">
      {exams.map(({ exam, table, courseName }) => (
        <article key={exam.id} className="space-y-4 rounded-lg border bg-card p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="min-w-0">
              <p className="font-medium leading-6">{exam.name}</p>
              <p className="text-xs text-muted-foreground">
                {formatDateTr(exam.examDate)}
                {exam.classAverage !== null ? ` · Sınıf ortalaması: ${fmt(exam.classAverage)}` : ''}
              </p>
            </div>
            <p className="tabular-nums leading-none">
              <span className="text-2xl font-semibold tracking-tight">{fmt(exam.score!)}</span>
              <span className="text-muted-foreground"> / {fmt(exam.maxScore)}</span>
            </p>
          </div>
          {table ? (
            <CurriculumTable
              table={table}
              examDate={exam.examDate}
              overall={{ got: exam.score, max: exam.maxScore }}
              courseName={courseName}
            />
          ) : (
            <p className="text-xs text-muted-foreground">
              Öğretmen sınavı resmî müfredata bağladığında, sınava kadar yapılan çalışma burada sonucun yanında görünür.
            </p>
          )}
        </article>
      ))}
    </div>
  )
}
