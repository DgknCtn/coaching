import { z } from 'zod'
import { uuidSchema } from './validation'

// DENEME SINAVI KARNESİ — tek kaynak (181, S4-1).
//
// Ders listesi, soru sayıları ve net kuralı burada; SQL karşılığı
// mock_subject_questions() ve üretilmiş `net` kolonu. İkisinin aynı
// olduğu tests/mock-exams.test.ts ile kilitli.
//
// NET: TYT/AYT'de 4 yanlış 1 doğruyu, LGS'de 3 yanlış 1 doğruyu götürür.

export const MOCK_EXAM_TYPES = ['TYT', 'AYT', 'LGS'] as const
export type MockExamType = (typeof MOCK_EXAM_TYPES)[number]

export interface MockSubject {
  key: string
  label: string
  questions: number
}

export const MOCK_SUBJECTS: Record<MockExamType, MockSubject[]> = {
  TYT: [
    { key: 'turkce', label: 'Türkçe', questions: 40 },
    { key: 'sosyal', label: 'Sosyal Bilimler', questions: 20 },
    { key: 'matematik', label: 'Temel Matematik', questions: 40 },
    { key: 'fen', label: 'Fen Bilimleri', questions: 20 },
  ],
  AYT: [
    { key: 'matematik', label: 'Matematik', questions: 40 },
    { key: 'fizik', label: 'Fizik', questions: 14 },
    { key: 'kimya', label: 'Kimya', questions: 13 },
    { key: 'biyoloji', label: 'Biyoloji', questions: 13 },
    { key: 'edebiyat', label: 'Türk Dili ve Edebiyatı', questions: 24 },
    { key: 'tarih1', label: 'Tarih-1', questions: 10 },
    { key: 'cografya1', label: 'Coğrafya-1', questions: 6 },
    { key: 'tarih2', label: 'Tarih-2', questions: 11 },
    { key: 'cografya2', label: 'Coğrafya-2', questions: 11 },
    { key: 'felsefe', label: 'Felsefe Grubu', questions: 12 },
    { key: 'din', label: 'Din Kültürü', questions: 6 },
  ],
  LGS: [
    { key: 'turkce', label: 'Türkçe', questions: 20 },
    { key: 'matematik', label: 'Matematik', questions: 20 },
    { key: 'fen', label: 'Fen Bilimleri', questions: 20 },
    { key: 'inkilap', label: 'T.C. İnkılap Tarihi', questions: 10 },
    { key: 'din', label: 'Din Kültürü', questions: 10 },
    { key: 'ingilizce', label: 'Yabancı Dil', questions: 10 },
  ],
}

/** Kaç yanlış bir doğruyu götürür. */
export function wrongPenaltyDivisor(type: MockExamType): number {
  return type === 'LGS' ? 3 : 4
}

/** SQL'deki üretilmiş kolonla aynı: iki basamağa yuvarlanmış net. */
export function netFor(type: MockExamType, correct: number, wrong: number): number {
  return Math.round((correct - wrong / wrongPenaltyDivisor(type)) * 100) / 100
}

export function subjectLabel(type: MockExamType, key: string): string {
  return MOCK_SUBJECTS[type].find(s => s.key === key)?.label ?? key
}

const count = z.number().int('Tam sayı girin.').min(0, 'Negatif olamaz.')

export const mockExamSchema = z
  .object({
    studentId: uuidSchema,
    examType: z.enum(MOCK_EXAM_TYPES),
    name: z.string().trim().min(1, 'Denemenin adını yazın.').max(120, 'Deneme adı en fazla 120 karakter olabilir.'),
    examDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Geçerli bir tarih girin.'),
    targetNet: z.number().min(0).max(160).nullable(),
    subjects: z
      .array(z.object({ subject: z.string(), correct: count, wrong: count, blank: count }))
      .min(1, 'En az bir dersin sonucunu girin.'),
  })
  .superRefine((v, ctx) => {
    const seen = new Set<string>()
    for (const s of v.subjects) {
      const def = MOCK_SUBJECTS[v.examType].find(d => d.key === s.subject)
      if (!def) {
        ctx.addIssue({ code: 'custom', message: `${v.examType} denemesinde "${s.subject}" dersi yok.` })
        continue
      }
      if (seen.has(s.subject)) ctx.addIssue({ code: 'custom', message: `${def.label} iki kez girilmiş.` })
      seen.add(s.subject)
      if (s.correct + s.wrong + s.blank > def.questions) {
        ctx.addIssue({ code: 'custom', message: `${def.label}: doğru + yanlış + boş ${def.questions} soruyu aşamaz.` })
      }
    }
  })

export type MockExamInput = z.input<typeof mockExamSchema>
