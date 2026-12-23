'use client'

import { useState, useTransition } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { createStudentAction, updateStudentAction } from '../actions'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent } from '@/components/ui/card'
import { EXAM_TYPE_OPTIONS, GRADE_LEVELS, SERVICE_DRAFT_OPTIONS } from '@/lib/validation'

// İSTEMCİ ŞEMASI SUNUCUNUNKİYLE AYNI KURALI TAŞIR.
//
// Bu dosya lib/validation.ts'teki studentSchema'nın küçültülmüş bir
// kopyası; ikisi ayrışırsa form kabul ettiği bir kaydı sunucuya
// gönderip orada reddettirir ve kullanıcı hatayı alanın yanında değil,
// gönderdikten sonra görür.
const phoneRule = z.string().min(7, 'Telefon numarası en az 7 karakter olmalı.').max(30, 'Telefon numarası çok uzun.')

const schema = z.object({
  fullName: z.string().min(2, 'Ad en az 2 karakter'),
  // Veli telefonu (178, R4): yeni öğrencide zorunlu, düzenlemede isteğe
  // bağlı (eski kayıtlar girmeye zorlanmaz) — createSchema aşağıda.
  guardianPhone: phoneRule.optional().or(z.literal('')),
  email: z.string().email('Geçerli e-posta').optional().or(z.literal('')),
  phone: z
    .string()
    .min(7, 'Telefon numarası en az 7 karakter olmalı.')
    .max(30, 'Telefon numarası çok uzun.')
    .optional()
    .or(z.literal('')),
  gradeLevel: z.string().optional(),
  examType: z.string().optional(),
  lessonType: z.string().optional(),
  notes: z.string().optional(),
  // Revize 3.2 S4 — hiçbiri zorunlu değil; yalnız öğretmen görür.
  guardianName: z.string().max(120).optional(),
  guardianRelation: z.enum(['', 'anne', 'baba', 'diger']).optional(),
  guardian2Name: z.string().max(120).optional(),
  guardian2Phone: phoneRule.optional().or(z.literal('')),
  school: z.string().max(160).optional(),
  schoolClass: z.string().max(40).optional(),
  prepSchool: z.string().max(160).optional(),
})
type FormData = z.infer<typeof schema>
// Revize 3.2 S4: veli telefonu iki formda da "önerilir" (zorunlu değil).
const createSchema = schema


interface Props {
  defaultValues?: Partial<FormData>
  mode?: 'create' | 'edit'
  studentId?: string
}

export function StudentForm({ defaultValues, mode = 'create', studentId }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [serverError, setServerError] = useState<string | null>(null)
  // ÇOKLU HİZMET (R7-04 §5): react-hook-form'a bağlanmadı çünkü
  // öğrenci kaydının bir alanı değil, kayıtla birlikte açılan ayrı
  // satırlar. Düzenleme modunda hiç gösterilmiyor — var olan hizmetler
  // Ders & Görüşmeler'de yönetiliyor, ikinci bir yazma yolu hangisinin
  // geçerli olduğunu belirsizleştirirdi.
  const [serviceDrafts, setServiceDrafts] = useState<string[]>([])

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(mode === 'create' ? createSchema : schema),
    defaultValues,
  })

  const onSubmit = (data: FormData) => {
    setServerError(null)
    const profile = {
      guardianName: data.guardianName ?? '',
      guardianRelation: (data.guardianRelation ?? '') as '' | 'anne' | 'baba' | 'diger',
      guardian2Name: data.guardian2Name ?? '',
      guardian2Phone: data.guardian2Phone ?? '',
      school: data.school ?? '',
      schoolClass: data.schoolClass ?? '',
      prepSchool: data.prepSchool ?? '',
    }
    startTransition(async () => {
      // R6-11: düzenleme modu artık gerçekten kaydediyor. Önceden
      // `mode`/`studentId` propları alınıyordu ama onSubmit her durumda
      // createStudentAction çağırıyordu — düzenleme yolu ölü koddu.
      if (mode === 'edit' && studentId) {
        const result = await updateStudentAction(
          studentId,
          data.fullName,
          data.email || undefined,
          data.phone || undefined,
          data.gradeLevel || undefined,
          data.examType || undefined,
          data.lessonType || undefined,
          data.notes || undefined,
          data.guardianPhone ?? '',
          profile
        )
        if (result?.error) {
          setServerError(result.error)
          return
        }
        if (result?.warning) toast.warning(result.warning)
        else toast.success('Öğrenci bilgileri güncellendi.')
        router.push(`/teacher/students/${studentId}`)
        router.refresh()
        return
      }

      const result = await createStudentAction(
        data.fullName,
        data.email || undefined,
        data.phone || undefined,
        data.gradeLevel || undefined,
        data.examType || undefined,
        data.lessonType || undefined,
        data.notes || undefined,
        serviceDrafts,
        data.guardianPhone,
        profile
      )
      if (result?.error) setServerError(result.error)
      else if (result?.warning) {
        toast.warning(result.warning)
        router.push(`/teacher/students/${result.studentId}`)
      }
    })
  }

  return (
    <Card>
      <CardContent className="pt-5">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="fullName">Ad Soyad *</Label>
            <Input id="fullName" placeholder="Ahmet Yılmaz" aria-invalid={!!errors.fullName} aria-describedby={errors.fullName ? 'fullName-error' : undefined} {...register('fullName')} />
            {errors.fullName && <p id="fullName-error" className="text-xs text-destructive">{errors.fullName.message}</p>}
          </div>

          {/* R6-11: iki alan BAĞIMSIZDIR. "9. Sınıf + YKS" ya da
              "10. Sınıf + IB" geçerli kombinasyonlardır; form da backend de
              aralarında kısıtlama uygulamaz. */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="examType">Hazırlık Programı</Label>
              <NativeSelect
                id="examType"
                {...register('examType')}
              >
                <option value="">Seçin</option>
                {EXAM_TYPE_OPTIONS.map(e => <option key={e.value} value={e.value}>{e.label}</option>)}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="gradeLevel">Sınıf / Durum</Label>
              <NativeSelect
                id="gradeLevel"
                {...register('gradeLevel')}
              >
                <option value="">Seçin</option>
                {GRADE_LEVELS.map(g => <option key={g} value={g}>{g}</option>)}
              </NativeSelect>
            </div>
          </div>

{/* R7-04 §5: tek seçimli "Çalışma Modeli" kalktı. Bir öğrencinin
              aynı anda hem grup dersi hem bireysel koçluğu olabiliyor;
              tek seçim bunlardan birini görünmez kılıyordu. */}
          {mode === 'create' && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">
                Hizmetler <span className="text-muted-foreground">(isteğe bağlı)</span>
              </legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {SERVICE_DRAFT_OPTIONS.map((o) => (
                  <label
                    key={o.value}
                    className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      className="size-4"
                      checked={serviceDrafts.includes(o.value)}
                      onChange={(e) =>
                        setServiceDrafts((prev) =>
                          e.target.checked
                            ? [...prev, o.value]
                            : prev.filter((v) => v !== o.value)
                        )
                      }
                    />
                    {o.label}
                  </label>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Seçilenler pasif olarak açılır. Gün ve saat, öğrencinin Ders &amp;
                Görüşmeler ekranından tamamlanıp aktifleştirilir. Grup dersi,
                grubun oluşturulabildiği o ekrandan eklenir.
              </p>
            </fieldset>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="email">E-posta</Label>
              <Input id="email" type="email" placeholder="ornek@mail.com" aria-describedby="email-note" {...register('email')} />
              <p id="email-note" className="text-xs text-muted-foreground">
                Boş bırakılabilir; öğrenci hesabına davet için gerekir.
              </p>
              {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="guardianPhone">
                Veli telefonu <span className="text-muted-foreground">(önerilir)</span>
              </Label>
              <Input id="guardianPhone" type="tel" placeholder="05xx xxx xx xx" {...register('guardianPhone')} />
              {errors.guardianPhone && <p className="text-xs text-destructive">{errors.guardianPhone.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone">
                Öğrencinin telefonu <span className="text-muted-foreground">(boş bırakılabilir)</span>
              </Label>
              <Input id="phone" type="tel" placeholder="05xx xxx xx xx" {...register('phone')} />
              {/* Telefonun hata mesajı hiç render edilmiyordu: alan
                  reddedilirse kullanıcı formun neden gönderilmediğini
                  göremezdi. */}
              {errors.phone && <p className="text-xs text-destructive">{errors.phone.message}</p>}
            </div>
          </div>

          {/* Revize 3.2 S4: veli ve okul bilgileri — hiçbiri zorunlu değil.
              Öğrenciye ve veliye GÖRÜNMEZ (198, öğretmene özel tablo). */}
          <fieldset className="space-y-3 rounded-md border border-border p-3">
            <legend className="px-1 text-sm font-medium">
              Veli ve okul <span className="text-muted-foreground">(isteğe bağlı · yalnız siz görürsünüz)</span>
            </legend>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="guardianName">Veli adı</Label>
                <Input id="guardianName" placeholder="Ayşe Yılmaz" {...register('guardianName')} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="guardianRelation">Yakınlığı</Label>
                <NativeSelect id="guardianRelation" {...register('guardianRelation')}>
                  <option value="">Seçin</option>
                  <option value="anne">Anne</option>
                  <option value="baba">Baba</option>
                  <option value="diger">Diğer</option>
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="guardian2Name">İkinci veli adı</Label>
                <Input id="guardian2Name" {...register('guardian2Name')} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="guardian2Phone">İkinci veli telefonu</Label>
                <Input id="guardian2Phone" type="tel" placeholder="05xx xxx xx xx" {...register('guardian2Phone')} />
                {errors.guardian2Phone && <p className="text-xs text-destructive">{errors.guardian2Phone.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="school">Okul</Label>
                <Input id="school" placeholder="Atatürk Anadolu Lisesi" {...register('school')} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="schoolClass">Şube</Label>
                <Input id="schoolClass" placeholder="12-B" {...register('schoolClass')} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="prepSchool">Dershane ya da kurs</Label>
                <Input id="prepSchool" {...register('prepSchool')} />
              </div>
            </div>
          </fieldset>

          {/* R6-07: notlar artık academic_notes tablosunda ve öğrenci
              detayındaki Akademik Not sekmesinden yönetiliyor. Burada yalnız
              OLUŞTURMA anında bir ilk not alınır (kaydedilirken akademik nota
              dönüşür). Düzenleme modunda alan gösterilmez — aksi halde ikinci
              bir yazma yolu oluşur ve hangisinin geçerli olduğu belirsizleşir. */}
          {mode === 'create' && (
            <div className="space-y-1.5">
              <Label htmlFor="notes">
                İlk akademik not <span className="text-muted-foreground">(isteğe bağlı)</span>
              </Label>
              <Textarea
                id="notes"
                rows={3}
                placeholder="Örn: Parçalı fonksiyonda zorlanıyor. Salı akşamları çalışamıyor."
                {...register('notes')}
              />
              <p className="text-xs text-muted-foreground">
                Yalnız eğitmenlere görünür. Sonraki notları öğrenci detayındaki
                Akademik Not sekmesinden ekleyebilirsiniz.
              </p>
            </div>
          )}

          {serverError && <p className="text-sm text-destructive">{serverError}</p>}

          <div className="flex gap-3 pt-2">
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              {mode === 'create' ? 'Öğrenci Oluştur' : 'Kaydet'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => router.back()}>
              İptal
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
