import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { listLibraryBooks, suggestBooks, type LibraryBook } from '@iz/shared/services/book-library'
import { possessive } from '@iz/shared/format'
import { Button, buttonVariants } from '@/components/ui/button'
import { createClient } from '@/lib/supabase/server'
import { getTeacherContext } from '@/lib/workspace'
import { PickBook } from './pick-book'

// İLK KİTAP ÖDEV EKRANINDA SEÇİLİR (web-ux-plan §6). Önce öğretmenin kendi
// kitapları, sonra hazır kütüphane; seçilen kitap öğrenciye atanır, dönem
// yoksa açılır. Mobildeki ilk hafta akışıyla aynı kural.

export async function FirstBook({ studentId, name, exam }: { studentId: string; name: string; exam: string | null }) {
  const { workspaceId } = await getTeacherContext()
  const supabase = await createClient()
  const [own, library] = await Promise.all([
    supabase.from('books').select('id, title, subject, publisher, level_exam').eq('workspace_id', workspaceId).eq('status', 'active').order('title').limit(200),
    listLibraryBooks(supabase),
  ])
  if (own.error) throw own.error
  const mine = own.data as LibraryBook[]
  const books = [
    ...suggestBooks(mine, exam).map(b => ({ ...b, library: false })),
    ...suggestBooks(library, exam).map(b => ({ ...b, library: true })),
  ].slice(0, 6)

  return (
    <div className="mx-auto max-w-2xl p-6 md:p-8">
      <Button variant="ghost" size="icon" render={<Link href={`/teacher/students/${studentId}`} aria-label="Geri" />}>
        <ArrowLeft className="size-5" />
      </Button>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight">{possessive(name.split(' ')[0])} ilk kitabı hangisi?</h1>
      <p className="mt-1 text-muted-foreground">Seçince ödev ekranı açılır.</p>
      {books.length > 0 ? (
        <PickBook studentId={studentId} books={books} />
      ) : (
        <p className="mt-6 text-muted-foreground">Henüz kitap yok. İçindekiler listesini yapıştırarak birkaç dakikada ekleyebilirsiniz.</p>
      )}
      <Link href="/teacher/books/new" className={buttonVariants({ variant: books.length ? 'ghost' : 'default', className: 'mt-4 h-11' })}>
        {books.length ? 'Başka kitap ekle' : 'Kitap ekle'}
      </Link>
    </div>
  )
}
