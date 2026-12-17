import { z } from 'zod'
import {
  LEVEL_EXAMS,
  CURRICULUM_PROGRAMS,
  SUBJECTS,
  TRACKING_MODES,
  VIDEO_MODES,
  RESOURCE_TYPES,
  STRUCTURE_KINDS,
  EDITION_YEAR_MIN,
  EDITION_YEAR_MAX,
} from './book-taxonomy'

// Ders/seviye/takip/video listeleri artık lib/book-taxonomy.ts'te (R4 §3).
// Buradan yeniden dışa aktarılıyorlar ki mevcut importlar kırılmasın.
export { LEVEL_EXAMS, CURRICULUM_PROGRAMS, SUBJECTS, TRACKING_MODES, VIDEO_MODES, RESOURCE_TYPES, STRUCTURE_KINDS }

// Server Action'larda kullanılan paylaşılan doğrulama şemaları.
// Client tarafındaki react-hook-form doğrulaması kolayca atlanabilir;
// bu şemalar sunucuda son savunma hattıdır (DB constraint'lerinden önce
// anlamlı, Türkçe hata mesajları üretmek için).

// Seçenek listelerinin TEK kaynağı. Daha önce her form kendi kopyasını
// tutuyordu ve listeler birbirinden ayrışmıştı (öğrenci formunda 6, kitap
// formunda 4 sınav türü vardı). Formlar artık buradan import ediyor.
//
// R6-11: "Sınav Türü" -> "Hazırlık Programı".
//
// Öğrencinin NEYE HAZIRLANDIĞI ile ŞU AN NEREDE OLDUĞU (GRADE_LEVELS)
// bağımsızdır ve birbirini kısıtlamaz: 9. Sınıf + YKS, 10. Sınıf + IB ya da
// Mezun + ALES geçerli kombinasyonlardır.
//
// DB tarafındaki CHECK 033_student_prep_program.sql ile bu listeyi kabul
// edecek şekilde genişletildi; eski değerler (KPSS, DGS, Other) korunuyor
// ki geçmişte kaydedilmiş satırlar okunmaya devam etsin.
export const EXAM_TYPES = [
  'Yok',
  'LGS',
  'YKS',
  'TYT',
  'AYT',
  'IB',
  'SAT',
  'AP',
  'DGS',
  'ALES',
  'KPSS',
  'Diğer',
] as const
export const LESSON_TYPES = ['yuz_yuze_ozel', 'online_birebir', 'online_grup', 'bireysel_kocluk'] as const

/** Form etiketi: "Hazırlık Programı". */
export const EXAM_TYPE_OPTIONS: { value: string; label: string }[] = EXAM_TYPES.map(v => ({
  value: v,
  label: v,
}))

/**
 * YENİ ÖĞRENCİDE HİZMET TASLAKLARI (R7-04 Rev.3 §5).
 *
 * Eski tek seçimli "Çalışma Modeli" bir öğrencinin TEK bir şeyi
 * olduğunu varsayıyordu; gerçekte "Çarşamba grup matematik + Cumartesi
 * bireysel koçluk" sıradan bir kombinasyon. Kayıt anında birden fazla
 * hizmet seçilebiliyor.
 *
 * SEÇİLENLER PASİF AÇILIR: kayıt anında gün ve saat henüz belli değil.
 * Pasif satır oturum üretmez, sayaçlara girmez, ana temas olmaz; Ders &
 * Görüşmeler ekranında düzeni tamamlanıp aktifleştirilir. Alternatif —
 * kayıt formunda gün/saat sormak — öğrenci eklemeyi bir program
 * planlama seansına çevirirdi.
 *
 * GRUP BURADA YOK: grup hizmeti bir gruba bağlı olmak zorunda (074
 * CHECK) ve grup henüz seçilemez. Grup dersi, grubun oluşturulabildiği
 * yerde — Ders & Görüşmeler'de — eklenir.
 */
export const SERVICE_DRAFT_OPTIONS: {
  value: string
  label: string
  kind: 'ders' | 'kocluk'
  medium: 'online' | 'yuz_yuze'
}[] = [
  { value: 'ders_yuz_yuze', label: 'Yüz yüze birebir ders', kind: 'ders', medium: 'yuz_yuze' },
  { value: 'ders_online', label: 'Online birebir ders', kind: 'ders', medium: 'online' },
  { value: 'kocluk_yuz_yuze', label: 'Yüz yüze koçluk', kind: 'kocluk', medium: 'yuz_yuze' },
  { value: 'kocluk_online', label: 'Online koçluk', kind: 'kocluk', medium: 'online' },
]

export const SERVICE_DRAFT_VALUES = SERVICE_DRAFT_OPTIONS.map((o) => o.value)

/** R6-11: "Ders Türü" -> "Çalışma Modeli". DEĞERLER DEĞİŞMEZ; yalnız
 *  kullanıcıya görünen alan adı değişir, bu yüzden migration gerekmez.
 *  R7-04: form alanı kaldırıldı (yerine çoklu hizmet geldi); sabit,
 *  eski kayıtları okuyan yerler için duruyor. */
export const LESSON_TYPE_OPTIONS: { value: string; label: string }[] = [
  { value: 'yuz_yuze_ozel', label: 'Yüzyüze Özel Ders' },
  { value: 'online_birebir', label: 'Online Birebir' },
  { value: 'online_grup', label: 'Online Grup' },
  { value: 'bireysel_kocluk', label: 'Bireysel Koçluk' },
]

export const GRADE_LEVELS = ['9. Sınıf', '10. Sınıf', '11. Sınıf', '12. Sınıf', 'Mezun', 'Diğer'] as const

// TELEFON VE E-POSTA İSTEĞE BAĞLI (Finans TEST 01-02, 17.10.2026).
//
// Telefon bir süre zorunluydu; öğrenci açmayı iletişim bilgisine bağlamak
// kaydı engelliyordu. İletişim bilgisi ancak ilgili özellik (davet,
// WhatsApp) kullanılacağında istenir.
//
// TELEFONA BİÇİM DAYATILMAZ: "0532...", "+90 532...", dahili numara —
// hepsi geçerli girişler. Yazılırsa en az 7 karakter olmalı.
//
// VERİTABANINDA NOT NULL YOK: mevcut kayıtların bir kısmı boş ve onları
// migration ile reddetmek uygulanmış bir geçmişi kırardı. Bu bir ürün
// kuralı; yeri doğrulama katmanı.
export const studentSchema = z.object({
  fullName: z.string().trim().min(2, 'Ad Soyad en az 2 karakter olmalı.').max(120),
  // E-POSTA İSTEĞE BAĞLI (10a): e-postası olmayan öğrenci kullanıcı adı +
  // PIN ile giriyor. Yazılırsa geçerli olmalı; öğrenci davet linki yalnız
  // e-postası olan öğrenciye kesilir (invite-actions.ts).
  email: z.string().trim().email('Geçerli bir e-posta girin.').optional().or(z.literal('')),
  phone: z
    .string()
    .trim()
    .min(7, 'Telefon numarası en az 7 karakter olmalı.')
    .max(30, 'Telefon numarası çok uzun.')
    .optional()
    .or(z.literal('')),
  // Veli telefonu (178, R4): düzenlemede isteğe bağlı (eski kayıtlar),
  // yeni öğrencide zorunlu (studentCreateSchema).
  guardianPhone: z
    .string()
    .trim()
    .min(7, 'Veli telefonu en az 7 karakter olmalı.')
    .max(30, 'Veli telefonu çok uzun.')
    .optional()
    .or(z.literal('')),
  gradeLevel: z.string().trim().max(30).optional().or(z.literal('')),
  examType: z.enum(EXAM_TYPES, { message: 'Geçersiz hazırlık programı.' }).optional().or(z.literal('')),
  lessonType: z.enum(LESSON_TYPES, { message: 'Geçersiz çalışma modeli.' }).optional().or(z.literal('')),
  notes: z.string().trim().max(2000).optional().or(z.literal('')),
})

/**
 * Öğretmene özel öğrenci profili (Revize 3.2 S4): hiçbiri zorunlu değil.
 * Yazıldığı yer students DEĞİL, student_teacher_profiles (198) — students
 * satırı veliye/öğrenciye açık, bu alanlar yalnız öğretmenin.
 */
const optShort = (max: number, label: string) =>
  z.string().trim().max(max, `${label} çok uzun.`).optional().or(z.literal(''))
export const GUARDIAN_RELATIONS = ['anne', 'baba', 'diger'] as const
export const GUARDIAN_RELATION_LABEL: Record<(typeof GUARDIAN_RELATIONS)[number], string> = { anne: 'Anne', baba: 'Baba', diger: 'Diğer' }
export const studentProfileSchema = z.object({
  guardianName: optShort(120, 'Veli adı'),
  guardianRelation: z.enum(GUARDIAN_RELATIONS, { message: 'Geçersiz yakınlık.' }).optional().or(z.literal('')),
  guardian2Name: optShort(120, 'İkinci veli adı'),
  guardian2Phone: z
    .string()
    .trim()
    .min(7, 'İkinci veli telefonu en az 7 karakter olmalı.')
    .max(30, 'İkinci veli telefonu çok uzun.')
    .optional()
    .or(z.literal('')),
  school: optShort(160, 'Okul adı'),
  schoolClass: optShort(40, 'Şube'),
  prepSchool: optShort(160, 'Dershane/kurs adı'),
})
export type StudentProfileInput = z.input<typeof studentProfileSchema>
export const STUDENT_PROFILE_KEYS = Object.keys(studentProfileSchema.shape) as (keyof StudentProfileInput)[]

/**
 * Yeni öğrenci. Revize 3.2 S4: veli telefonu iki formda da "önerilir" —
 * zorunlu DEĞİL (R4'ün 05.12.2026 kuralı kaldırıldı); boşsa profilde
 * "veli telefonu eksik" yazar.
 */
export const studentCreateSchema = studentSchema

export const uuidSchema = z.string().uuid('Geçersiz kayıt kimliği.')
const uuid = uuidSchema
const optionalDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Geçersiz tarih.')
  .optional()
  .or(z.literal(''))

export const termSchema = z.object({
  name: z.string().trim().min(2, 'Dönem adı en az 2 karakter olmalı.').max(120),
  startDate: optionalDate,
  endDate: optionalDate,
})

const sectionSchema = z.object({
  title: z.string().trim().min(1, 'Bölüm adı boş olamaz.').max(200),
  test_count: z
    .number({ message: 'Test sayısı sayı olmalı.' })
    .int('Test sayısı tam sayı olmalı.')
    .min(0, 'Test sayısı negatif olamaz.')
    .max(1000, 'Test sayısı çok yüksek.'),
  // R4 §3: bölümün niteliğini insan dilinde anlatan kısa not. Kur/etkinlik
  // gibi alt türler için ayrı veri modeli açmak yerine buraya yazılır.
  note: z.string().trim().max(500, 'Bölüm notu en fazla 500 karakter olabilir.').optional().or(z.literal('')),
  video_url: z.string().trim().url('Geçerli bir bağlantı girin.').max(500).optional().or(z.literal('')),
  // R7-02 §6.4: çok parçalı kaynakta bölümün bağlı olduğu Parça adı.
  // Tek parçalı kaynakta boştur ve hiçbir şey değiştirmez.
  part: z.string().trim().max(120, 'Parça adı en fazla 120 karakter olabilir.').optional().or(z.literal('')),
  // Sayfa takipli kitapta bölüm "sf. 1-56" gibi fiziksel kapsamla tanımlanır.
  page_start: z.number().int().min(1).max(100000).optional().nullable(),
  page_end: z.number().int().min(1).max(100000).optional().nullable(),
  // Kitap Girişi 3a: yeni kitap formunda içindekilerden gelen alt bölümler.
  // Varsa bölüm TESTSİZ kurulur, testler alt bölümlerle açılır.
  subsections: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(200),
        test_start: z.number().int().min(1).max(100000),
        test_end: z.number().int().min(1).max(100000),
      })
    )
    .max(100)
    .optional(),
})
  .refine(
    (v) => v.page_start == null || v.page_end == null || v.page_end >= v.page_start,
    { message: 'Bitiş sayfası başlangıçtan küçük olamaz.', path: ['page_end'] }
  )

const levelExam = z
  .enum(LEVEL_EXAMS, { message: 'Geçersiz seviye / sınav türü.' })
  .optional()
  .or(z.literal(''))

const editionYear = z
  .number({ message: 'Baskı yılı sayı olmalı.' })
  .int('Baskı yılı tam sayı olmalı.')
  .min(EDITION_YEAR_MIN, 'Baskı yılı çok eski.')
  .max(EDITION_YEAR_MAX, 'Baskı yılı çok ileri.')
  .optional()
  .nullable()

/** R6-14: öğretim programı. Verilmezse 'Belirtilmedi'. */
const curriculumProgram = z
  .enum(CURRICULUM_PROGRAMS, { message: 'Geçersiz öğretim programı.' })
  .default('Belirtilmedi')

const videoMode = z.enum(VIDEO_MODES, { message: 'Geçersiz video kullanımı seçimi.' }).default('none')

/** R7-02 §6.2: Kaynak Türü. Zorunlu değildir; verilmezse 'Belirtilmedi'. */
const resourceType = z
  .enum(RESOURCE_TYPES, { message: 'Geçersiz kaynak türü.' })
  .default('Belirtilmedi')

/** R7-02 §6.3: Tek Parça / Çok Parçalı. */
const structureKind = z
  .enum(STRUCTURE_KINDS, { message: 'Geçersiz kaynak yapısı.' })
  .default('single')
const videoUrl = z.string().trim().url('Geçerli bir video bağlantısı girin.').max(500).optional().or(z.literal(''))

// R4 §3. Değişenler: examType yerine levelExam (exam_type artık DB'de
// derive_exam_type ile türetiliyor), baskı yılı ve video desteği eklendi,
// termId opsiyonelleşti — kitap havuzu artık dönemden bağımsız (021).
export const bookSchema = z.object({
  title: z.string().trim().min(2, 'Kitap adı en az 2 karakter olmalı.').max(200),
  subject: z.string().trim().min(1, 'Ders alanı zorunlu.').max(80),
  publisher: z.string().trim().max(120).optional().or(z.literal('')),
  levelExam,
  curriculumProgram,
  editionYear,
  resourceType,
  structureKind,
  trackingMode: z.enum(TRACKING_MODES, { message: 'Geçersiz takip türü.' }).default('test'),
  description: z.string().trim().max(2000).optional().or(z.literal('')),
  videoMode,
  videoUrl,
  termId: uuid.optional().or(z.literal('')),
  sections: z.array(sectionSchema).min(1, 'En az bir bölüm ekleyin.').max(100),
})

// Kitap düzenleme (018). Oluşturma şemasından farkı: bölüm listesi ve
// takip türü yok — onlar ayrı RPC'lerle, tek tek yönetiliyor.
export const bookUpdateSchema = z.object({
  bookId: uuid,
  title: z.string().trim().min(2, 'Kitap adı en az 2 karakter olmalı.').max(200),
  subject: z.string().trim().min(1, 'Ders alanı zorunlu.').max(80),
  publisher: z.string().trim().max(120).optional().or(z.literal('')),
  levelExam,
  curriculumProgram,
  editionYear,
  resourceType,
  structureKind,
  description: z.string().trim().max(2000).optional().or(z.literal('')),
  videoMode,
  videoUrl,
})

// "Bu kitabın yeni baskısını oluştur" (R4 §1B, §8): 2026 içeriği eklenirken
// 2025 kaydı ezilmesin diye kitap kopyalanır.
export const bookEditionSchema = z.object({
  bookId: uuid,
  editionYear: z
    .number({ message: 'Baskı yılı sayı olmalı.' })
    .int('Baskı yılı tam sayı olmalı.')
    .min(EDITION_YEAR_MIN, 'Baskı yılı çok eski.')
    .max(EDITION_YEAR_MAX, 'Baskı yılı çok ileri.'),
  title: z.string().trim().max(200).optional().or(z.literal('')),
})

// Kütüphaneden toplu kopyalama (069).
//
// Üst sınır 50: her kitap onlarca bölüm ve yüzlerce test satırı demek;
// tek istekte binlerce satır yazmak hem yavaş hem de kazayla "tümünü
// seç"e basan koç için geri alması zor bir sonuç.
export const librarySelectionSchema = z.object({
  bookIds: z
    .array(uuid)
    .min(1, 'En az bir kitap seçin.')
    .max(50, 'Tek seferde en fazla 50 kitap eklenebilir.'),
})

// Kütüphaneye öneri kararı (069). Gerekçe reddetmede anlamlıdır; koç
// neden geri çevrildiğini görmeden kaynağı düzeltemez.
export const libraryReviewSchema = z.object({
  bookId: uuid,
  reason: z.string().trim().max(500).optional().or(z.literal('')),
})

export const sectionTitleSchema = z.object({
  sectionId: uuid,
  title: z.string().trim().min(1, 'Bölüm adı boş olamaz.').max(200),
})

export const sectionTestCountSchema = z.object({
  sectionId: uuid,
  testCount: z
    .number({ message: 'Test sayısı sayı olmalı.' })
    .int('Test sayısı tam sayı olmalı.')
    .min(1, 'Bölümde en az 1 test olmalı.')
    .max(200, 'Test sayısı çok yüksek.'),
})

export const newSectionSchema = z.object({
  bookId: uuid,
  title: z.string().trim().min(1, 'Bölüm adı boş olamaz.').max(200),
  testCount: z
    .number({ message: 'Test sayısı sayı olmalı.' })
    .int('Test sayısı tam sayı olmalı.')
    .min(1, 'Bölümde en az 1 test olmalı.')
    .max(200, 'Test sayısı çok yüksek.'),
})

/** R7-02 §6.5: 0 ilerlemeli kaynakta takip türü düzeltmesi. */
export const bookTrackingModeSchema = z.object({
  bookId: uuid,
  trackingMode: z.enum(TRACKING_MODES, { message: 'Geçersiz takip türü.' }),
})

/** R7-02 §6.5 kabul #2: bölümün sayfa aralığı düzenlenebilir olmalı. */
export const sectionPageRangeSchema = z
  .object({
    sectionId: uuid,
    pageStart: z
      .number({ message: 'Başlangıç sayfası sayı olmalı.' })
      .int('Başlangıç sayfası tam sayı olmalı.')
      .min(1, 'Başlangıç sayfası en az 1 olmalı.')
      .max(100000),
    pageEnd: z
      .number({ message: 'Bitiş sayfası sayı olmalı.' })
      .int('Bitiş sayfası tam sayı olmalı.')
      .min(1)
      .max(100000),
  })
  .refine(v => v.pageEnd >= v.pageStart, {
    message: 'Bitiş sayfası başlangıçtan küçük olamaz.',
    path: ['pageEnd'],
  })
  .refine(v => v.pageEnd - v.pageStart + 1 <= 1000, {
    message: 'Bir bölüm en fazla 1000 sayfa olabilir.',
    path: ['pageEnd'],
  })

/** R7-02 §6.4: Parça (fasikül/cilt/modül). */
export const bookPartSchema = z.object({
  bookId: uuid,
  title: z.string().trim().min(1, 'Parça adı boş olamaz.').max(120),
})

export const bookPartRenameSchema = z.object({
  partId: uuid,
  title: z.string().trim().min(1, 'Parça adı boş olamaz.').max(120),
})

export const sectionPartSchema = z.object({
  sectionId: uuid,
  partId: uuid.nullable(),
})

/**
 * R7-03: Alt Bölüm ve test aralığı.
 *
 * Test ADEDİ girilmez, `son - ilk + 1` olarak hesaplanır — şartnamenin
 * açık kuralı. Bu yüzden burada bir "count" alanı yoktur.
 *
 * ÇAKIŞMA KONTROLÜ YOK, bilinçli: aynı bölümdeki iki alt bölümün
 * aralıkları kesişebilir. 3D TYT'de "Temel Kavramlar Test 1-4" ile
 * "TÜMEVARIM I Test 1-4" aynı bölümde birlikte durur ve şartname bunu
 * çakışma saymaz — doğrulama da saymamalı.
 */
const testNumber = z
  .number()
  .int('Test numarası tam sayı olmalı.')
  .min(1, 'Test numarası 1 veya daha büyük olmalı.')
  .max(999, 'Test numarası en fazla 999 olabilir.')

function withRangeRules<T extends z.ZodObject<z.ZodRawShape>>(schema: T) {
  return schema
    .refine((v: any) => v.testEnd >= v.testStart, {
      message: 'Son test numarası ilkinden küçük olamaz.',
      path: ['testEnd'],
    })
    .refine((v: any) => v.testEnd - v.testStart + 1 <= 200, {
      message: 'Bir alt bölüm en fazla 200 test içerebilir.',
      path: ['testEnd'],
    })
}

export const subsectionSchema = withRangeRules(
  z.object({
    sectionId: uuid,
    title: z.string().trim().min(1, 'Alt bölüm adı boş olamaz.').max(200),
    testStart: testNumber,
    testEnd: testNumber,
  })
)

export const subsectionRenameSchema = z.object({
  subsectionId: uuid,
  title: z.string().trim().min(1, 'Alt bölüm adı boş olamaz.').max(200),
})

export const subsectionTestRangeSchema = withRangeRules(
  z.object({
    subsectionId: uuid,
    testStart: testNumber,
    testEnd: testNumber,
  })
)

/** R7-02 §8: bölüm birden fazla müfredat konusuna bağlanabilir. Boş liste
 *  eşlemeyi kaldırır — yanlış eşleme geri alınabilmeli (040 ilkesi). */
export const sectionTopicsSchema = z.object({
  sectionId: uuid,
  topicIds: z.array(uuid).max(20, 'Bir bölüme en fazla 20 konu bağlanabilir.'),
})

// R7 §4.2: Kitap Ata yalnız ilişkiyi kurar. Tarihler artık bu akıştan
// sorulmuyor; kaynağın planı (rol, hedef kapsam, başlangıç, hedef tarih)
// Kaynak Planı ekranında tamamlanıyor.
//
// scopeId OPSİYONELDİR: alan seçilmeden de atama yapılabilmeli, aksi
// halde henüz ders/kapsam tanımlamamış bir koç hiç kitap atayamazdı.
// Alanı boş kaynak "Alan atanmamış" grubunda görünür ve düzeltilebilir.
export const assignBookSchema = z.object({
  studentId: uuid,
  bookId: uuid,
  scopeId: uuid.nullish(),
  status: z.enum(['active', 'pending']).default('active'),
})

const homeworkItemSchema = z.object({
  student_book_assignment_id: uuid,
  book_test_id: uuid,
  /** Revize Mini 02: açık kalemin sepetten devri (create_homework_batch, 155). */
  carry: z.literal(true).optional(),
})

export const homeworkBatchSchema = z.object({
  workspaceId: uuid,
  termId: uuid,
  studentId: uuid,
  dueDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Geçerli bir teslim tarihi seçin.'),
  /** Son teslim anı (M1.0-01) — ISO; verilirse due_date onun İstanbul günüdür. */
  dueAt: z.string().datetime({ offset: true }).optional(),
  /** Mini 05/06: plan açıklaması (numaralı ön ek plandan gelir; 156 sınırı 160). */
  title: z.string().trim().max(160, 'Açıklama en fazla 160 karakter olabilir.').optional().or(z.literal('')),
  /** Ödev notu (R6-05) — isteğe bağlı, ödev başına tek alan. */
  note: z.string().trim().max(2000, 'Ödev notu en fazla 2000 karakter olabilir.').optional().or(z.literal('')),
  items: z.array(homeworkItemSchema).min(1, 'En az bir çalışma seçin.').max(500),
})

/**
 * Haftalık plan taslağı (019_weekly_plan_drafts, R6-18 kabul #95).
 *
 * Taslak yayınlanmış ödev DEĞİLDİR: ilerlemeye sayılmaz, öğrenciye görünmez.
 * Tek işi sepetin sayfa yenilemesinde ve cihaz değişiminde korunmasıdır.
 *
 * Şema draft-actions.ts içinde yereldi; sepet kalıcılığı R6-18'in zorunlu
 * regresyon kabullerinden biri olduğu için buraya taşındı ve test edilebilir
 * hale getirildi. Sınırlar bilinçli olarak yayınlama şemasından (500 kalem)
 * daha geniş: taslak henüz yayınlanmamış bir çalışma alanıdır.
 */
export const weeklyPlanDraftSchema = z.object({
  workspaceId: uuid,
  studentId: uuid,
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Geçerli bir teslim tarihi seçin.').optional().or(z.literal('')),
  dueAt: z.string().datetime({ offset: true }).optional(),
  title: z.string().trim().max(200).optional().or(z.literal('')),
  /** Ödev notu (R6-05). Sınır homeworkBatchSchema ile aynı. */
  note: z.string().trim().max(2000, 'Ödev notu en fazla 2000 karakter olabilir.').optional().or(z.literal('')),
  items: z
    .array(
      z.object({
        student_book_assignment_id: uuid,
        book_test_id: uuid,
      })
    )
    .max(1000, 'Taslakta en fazla 1000 çalışma tutulabilir.'),
})

export const CHECK_IN_MOODS = ['iyi', 'idare_eder', 'zorlaniyorum'] as const

export const checkInSchema = z.object({
  checkInId: uuid,
  mood: z.enum(CHECK_IN_MOODS, { message: 'Geçersiz durum seçimi.' }),
  message: z.string().trim().max(500, 'Mesaj en fazla 500 karakter olabilir.').optional().or(z.literal('')),
})

export const checkInScheduleSchema = z.object({
  studentId: uuid,
  intervalDays: z
    .number({ message: 'Periyot sayı olmalı.' })
    .int('Periyot tam sayı olmalı.')
    .min(1, 'Periyot en az 1 gün olmalı.')
    .max(30, 'Periyot en fazla 30 gün olabilir.'),
  isActive: z.boolean(),
})

/**
 * YENİ belirlenen şifre: en az 10 karakter (İnceleme raporu P0-2,
 * 05.12.2026). Girişte (loginSchema) eski 6 karakter sınırı KALIR: mevcut
 * kısa şifreli kullanıcılar giriş yapabilmeli; kural yalnız şifre
 * belirlenirken işler.
 */
const newPassword = z.string().min(10, 'Şifre en az 10 karakter olmalı.').max(72)

export const loginSchema = z.object({
  email: z.string().trim().email('Geçerli bir e-posta girin.'),
  password: z.string().min(6, 'Şifre en az 6 karakter olmalı.').max(72),
})

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Geçerli bir e-posta girin.'),
})

// Yeni şifre belirleme. Kurallar loginSchema ile aynı; ek olarak iki alan
// birbiriyle eşleşmeli.
// AYARLAR — hesap bilgileri (072).
export const accountProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Ad Soyad en az 2 karakter olmalı.').max(120),
  workspaceName: z
    .string()
    .trim()
    .min(2, 'Çalışma alanı adı en az 2 karakter olmalı.')
    .max(120),
})

/**
 * AYARLAR — şifre değiştirme.
 *
 * Sıfırlama şemasından tek farkı MEVCUT ŞİFRE: sıfırlamada kullanıcının
 * kimliği e-posta bağlantısıyla kanıtlanıyor, oturum içinde ise hiçbir
 * şey kanıtlanmıyor. Açık bırakılmış bir bilgisayarın başına geçen biri,
 * mevcut şifre sorulmazsa hesabı tek tıkla ele geçirir.
 */
export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, 'Mevcut şifrenizi girin.').max(72),
    password: newPassword,
    passwordConfirm: z.string().max(72),
  })
  .refine((v) => v.password === v.passwordConfirm, {
    message: 'Şifreler eşleşmiyor.',
    path: ['passwordConfirm'],
  })
  .refine((v) => v.password !== v.currentPassword, {
    message: 'Yeni şifre mevcut şifreyle aynı olamaz.',
    path: ['password'],
  })

export const passwordResetSchema = z
  .object({
    password: newPassword,
    passwordConfirm: z.string().max(72),
  })
  .refine((v) => v.password === v.passwordConfirm, {
    message: 'Şifreler eşleşmiyor.',
    path: ['passwordConfirm'],
  })

export const registerSchema = loginSchema.extend({
  password: newPassword,
  fullName: z.string().trim().min(2, 'Ad Soyad en az 2 karakter olmalı.').max(120),
  workspaceName: z.string().trim().max(120).optional().or(z.literal('')),
  /**
   * Partner referans kodu — elle giriş (opsiyonel).
   *
   * Kod bugüne kadar YALNIZ `/?ref=KOD` bağlantısından gelebiliyordu;
   * partnerin kodunu sözlü olarak paylaştığı durumda girilecek yer yoktu.
   *
   * BİÇİM BURADA DAYATILMAZ: geçersiz kod kaydı REDDETMEZ, sunucuda
   * sessizce yok sayılır (059'un kararı). Yanlış bir kod yüzünden
   * kaydolamayan kullanıcı, kazanılmamış bir müşteridir.
   */
  partnerCode: z.string().trim().max(20).optional().or(z.literal('')),
})

// Davet kabul: ad, e-posta, şifre.
export const acceptInviteSchema = z.object({
  fullName: z.string().trim().min(2, 'Ad Soyad en az 2 karakter olmalı.').max(120),
  email: z.string().trim().email('Geçerli bir e-posta girin.'),
  password: newPassword,
})

// Zod hatalarını tek bir kullanıcı-dostu string'e çevirir.
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Girdiğiniz bilgiler geçersiz.'
}
