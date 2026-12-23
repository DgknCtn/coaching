import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { StudentForm } from './student-form'

export const metadata: Metadata = { title: 'Yeni öğrenci' }

export default function NewStudentPage() {
  return (
    <div className="p-6 max-w-xl mx-auto">
      <div className="flex items-center gap-2 mb-6">
        <Button variant="ghost" size="icon-sm" render={<Link href="/teacher/students" aria-label="Geri" />}>
          <ArrowLeft className="size-4" />
        </Button>
        <h1 className="text-xl font-semibold">Yeni Öğrenci</h1>
      </div>
      <StudentForm />
    </div>
  )
}
