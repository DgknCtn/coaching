'use client'

import Link from 'next/link'
import { useMemo, useState, useTransition } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Plus, Loader2, Search } from 'lucide-react'
import { assignBookAction } from '../actions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { CURRICULUM_PROGRAM_OPTIONS } from '@/lib/book-taxonomy'
import type { StudentScope } from '@/lib/student-scopes'
import { actionToast } from '@/lib/undo-toast'

// Kitap Ata (R4 + R6-15 + R7 Kaynak Mimarisi §4.2).
//
// Tek dropdown 10-15 kitapta çalışıyordu; onlarca/yüzlerce kaynakta isimler
// karışıyor ve aynı adlı baskılar ayırt edilemiyordu. R6-15 arama + filtre
// ekliyor.
//
// KRİTİK KURAL: Filtre YALNIZ LİSTEYİ DARALTIR, atamayı kısıtlamaz.
// 10. sınıf öğrencisine 9. sınıf kaynağı atanabilmelidir (kabul #81) —
// eksik konuyu kapatmak gerçek ve sık bir senaryodur.
//
// R7 — PENCERE YALNIZ İLİŞKİYİ KURAR (§4.2):
//
//   SORULAN:    Ders/Kapsam + Kitap.
//   SORULMAYAN: Başlangıç ve Hedef Bitiş tarihi.
//
// Tarihler buradan KALDIRILDI çünkü atama anında hedef kapsam henüz
// seçilmemiştir; kapsamı bilmeden tarih vermek, tempoyu baştan yanlış bir
// paydaya bağlar. Plan detayları Kaynak Planı'na aittir ve atama sonrası
// "Kaynak planını tamamla" bağlantısıyla oraya yönlendirilir. Kolonlar ve
// mevcut veriler yerinde durur; yalnız bu pencere onları sormaz.

const schema = z.object({
  bookId: z.string().min(1, 'Kitap seçin'),
  scopeId: z.string().optional(),
  /** Ödev akışı (26.11.2026) §1: varsayılan Aktif; Bekliyor bilerek seçilir. */
  status: z.enum(['active', 'pending']),
})
type FormData = z.infer<typeof schema>

export interface AssignableBook {
  id: string
  title: string
  subject: string
  publisher?: string | null
  level_exam?: string | null
  edition_year?: number | null
  curriculum_program?: string | null
}

interface Props {
  studentId: string
  books: AssignableBook[]
  /** Çalışma alanının ders/kapsam listesi (lib/student-scopes.ts). */
  scopes: StudentScope[]
  /**
   * Ders bloğundan açıldıysa o alan (§4.2). Seçim yine değiştirilebilir:
   * yanlış bloktan açmak, pencereyi kapatıp yeniden açmayı gerektirmesin.
   */
  defaultScopeId?: string | null
  /** Blok içindeki "+ Kaynak Ekle" satırları için kompakt tetikleyici. */
  triggerLabel?: string
}

function uniqueSorted(values: (string | null | undefined)[]): string[] {
  return Array.from(new Set(values.filter((v): v is string => !!v))).sort((a, b) =>
    a.localeCompare(b, 'tr')
  )
}

/** Aynı adlı farklı baskılar baskı yılıyla ayrışır (kabul #82). */
function bookOptionLabel(book: AssignableBook): string {
  const parts = [book.title]
  if (book.publisher) parts.push(book.publisher)
  if (book.level_exam) parts.push(book.level_exam)
  if (book.edition_year != null) parts.push(String(book.edition_year))
  return parts.join(' · ')
}

export function AssignBookDialog({
  studentId,
  books,
  scopes,
  defaultScopeId,
  triggerLabel = 'Kitap Ata',
}: Props) {
  const [open, setOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [serverError, setServerError] = useState<string | null>(null)
  /** Atama sonrası CTA (§4.2): pencere kapanmaz, bir sonraki adımı söyler. */
  const [assigned, setAssigned] = useState<{ bookId: string; status: 'active' | 'pending' } | null>(null)

  const [search, setSearch] = useState('')
  const [subject, setSubject] = useState('')
  const [level, setLevel] = useState('')
  const [program, setProgram] = useState('')

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { scopeId: defaultScopeId ?? '', status: 'active' },
  })

  // Seçenek listeleri gerçekten atanabilir kitaplardan türetilir; hiç
  // karşılığı olmayan bir filtre değeri gösterilmez.
  const subjects = useMemo(() => uniqueSorted(books.map(b => b.subject)), [books])
  const levels = useMemo(() => uniqueSorted(books.map(b => b.level_exam)), [books])

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('tr')
    return books.filter(b => {
      // Arama kitap adı VE yayın/marka üzerinde çalışır.
      if (term) {
        const haystack = `${b.title} ${b.publisher ?? ''}`.toLocaleLowerCase('tr')
        if (!haystack.includes(term)) return false
      }
      if (subject && b.subject !== subject) return false
      if (level && b.level_exam !== level) return false
      if (program && (b.curriculum_program ?? 'Belirtilmedi') !== program) return false
      return true
    })
  }, [books, search, subject, level, program])

  const hasActiveFilter = Boolean(search || subject || level || program)

  const onSubmit = (data: FormData) => {
    setServerError(null)
    startTransition(async () => {
      const result = await assignBookAction(studentId, data.bookId, data.scopeId || null, data.status)
      if (result?.error && !result.assignmentId) {
        setServerError(result.error)
      } else {
        if (result?.error) setServerError(result.error)
        reset({ scopeId: defaultScopeId ?? '', status: 'active' })
        setSearch('')
        setSubject('')
        setLevel('')
        setProgram('')
        setAssigned({ bookId: data.bookId, status: result?.status ?? 'pending' })
        if (result.undoId) actionToast('Kitap atandı.', studentId, result.undoId, closeDialog)
      }
    })
  }

  const closeDialog = () => {
    setAssigned(null)
    setOpen(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        setOpen(next)
        if (!next) setAssigned(null)
      }}
    >
      <DialogTrigger
        render={
          <Button size="xs" variant="outline">
            <Plus className="size-3" /> {triggerLabel}
          </Button>
        }
      />
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Kitap Ata</DialogTitle>
        </DialogHeader>
        {assigned ? (
          <div className="mt-2 space-y-4">
            {assigned.status === 'active' ? (
              <>
                <p className="text-sm">
                  Kaynak atandı ve <strong className="font-medium">Aktif</strong>. Hemen ödev verebilirsiniz.
                </p>
                <p className="text-xs text-muted-foreground">
                  Rol, hedef kapsam ve tarihler isteğe bağlı olarak Kitap planı&apos;nda belirlenir.
                </p>
              </>
            ) : (
              <>
                <p className="text-sm">
                  Kaynak atandı ve <strong className="font-medium">Bekliyor</strong>{' '}
                  durumunda açıldı.
                </p>
                <p className="text-xs text-muted-foreground">
                  Aktif&apos;e alınana kadar haftalık tempoya ve Ödev Ver ekranına girmez.
                </p>
              </>
            )}
            {serverError && <p className="text-xs text-destructive">{serverError}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setAssigned(null)
                  setServerError(null)
                }}
              >
                Başka kaynak ata
              </Button>
              {assigned.status === 'active' && (
                <Button
                  variant="outline"
                  render={
                    <Link
                      href={`/teacher/students/${studentId}/homework/new?book=${assigned.bookId}&onceki=1`}
                      onClick={closeDialog}
                    />
                  }
                >
                  Ödev ver
                </Button>
              )}
              {/* Etiket Button'ın children'ı; render elemanı boş kalır.
                  Link'in içine metin konursa Base UI öğeyi birleştiremiyor
                  ve "native <button> bekleniyordu" uyarısı üretiyor. */}
              <Button render={<Link href={`/teacher/students/${studentId}/goals`} onClick={closeDialog} />}>
                Kitap planını tamamla
              </Button>
            </div>
          </div>
        ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="mt-2 space-y-4">
          {/* SIRA ÖNEMLİ (§4.2): genel butondan girildiğinde ÖNCE
              Ders/Kapsam, SONRA kitap seçilir. Ders bloğundan açıldığında
              alan zaten doludur ve öğretmen doğrudan kitaba geçer. */}
          <div className="space-y-1.5">
            <Label htmlFor="scopeId">Ders / Kapsam</Label>
            <NativeSelect id="scopeId" disabled={scopes.length === 0} {...register('scopeId')}>
              {scopes.length === 0 ? (
                <option value="">Tanımlı ders/kapsam yok</option>
              ) : (
                <>
                  <option value="">Alan seçilmedi</option>
                  {scopes.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </>
              )}
            </NativeSelect>
            <p className="text-xs text-muted-foreground">
              Kaynak bu alanın bloğunda listelenir. Boş bırakılırsa
              &quot;Alan atanmamış&quot; altında görünür ve sonradan düzeltilebilir.
            </p>
          </div>

          <div className="space-y-2 rounded-lg border p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Kitap veya yayın adı ara"
                className="pl-9"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <NativeSelect
                aria-label="Ders"
                value={subject}
                onChange={e => setSubject(e.target.value)}
              >
                <option value="">Tüm dersler</option>
                {subjects.map(s => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </NativeSelect>

              <NativeSelect
                aria-label="Seviye / Sınav"
                value={level}
                onChange={e => setLevel(e.target.value)}
              >
                <option value="">Tüm seviyeler</option>
                {levels.map(l => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </NativeSelect>

              <NativeSelect
                aria-label="Öğretim Programı"
                value={program}
                onChange={e => setProgram(e.target.value)}
              >
                <option value="">Tüm programlar</option>
                {CURRICULUM_PROGRAM_OPTIONS.map(c => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </NativeSelect>
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                Filtre yalnız listeyi daraltır; her kaynak atanabilir.
              </p>
              {hasActiveFilter && (
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onClick={() => {
                    setSearch('')
                    setSubject('')
                    setLevel('')
                    setProgram('')
                  }}
                >
                  Filtreleri temizle
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bookId">
              Kitap{' '}
              <span className="text-muted-foreground tabular-nums">
                ({filtered.length} kaynak)
              </span>
            </Label>
            <NativeSelect
              id="bookId"
              aria-invalid={!!errors.bookId} aria-describedby={errors.bookId ? 'bookId-error' : undefined}
              disabled={filtered.length === 0}
              {...register('bookId')}
            >
              {filtered.length === 0 ? (
                <option value="">Bu filtreyle eşleşen kaynak yok</option>
              ) : (
                <>
                  <option value="">Kitap seçin</option>
                  {filtered.map(b => (
                    <option key={b.id} value={b.id}>
                      {bookOptionLabel(b)}
                    </option>
                  ))}
                </>
              )}
            </NativeSelect>
            {errors.bookId && <p id="bookId-error" className="text-xs text-destructive">{errors.bookId.message}</p>}
          </div>

          {/* Başlangıç / Hedef Bitiş alanları BURADAN KALDIRILDI (§4.2).
              Tarih, hedef kapsam seçilmeden anlamlı bir tempo üretmez;
              ikisi birlikte Kaynak Planı'nda belirlenir. */}
          <div className="space-y-1.5">
            <Label htmlFor="status">Durum</Label>
            <NativeSelect id="status" {...register('status')}>
              <option value="active">Aktif — hemen ödev verilebilir</option>
              <option value="pending">Bekliyor — yalnız niyet, ödeve girmez</option>
            </NativeSelect>
            <p className="text-xs text-muted-foreground">
              Rol, hedef kapsam ve tarihler Kitap planı&apos;nda belirlenir.
            </p>
          </div>

          {serverError && <p className="text-xs text-destructive">{serverError}</p>}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={closeDialog}>
              İptal
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              Ata
            </Button>
          </div>
        </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
