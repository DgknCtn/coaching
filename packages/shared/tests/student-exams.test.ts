import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { groupQuestions, parseExamPaste, questionTotals } from '../src/exam-paste'
import { suggestScope } from '../src/loaders/student-exams'
import { saveExamResult } from '../src/services/student-exams'

// İz Revize 3.0 · Ekran 1-2, örnek öğrenci Doğa (OYSS raporu, 05.11.2026).
const OYSS = [
  'Soru No\tÖğrenme Çıktısı\tEn Yüksek Puan\tAlınan Puan',
  '1\tDik üçgende trigonometrik oranlar ve özdeşlikler\t15\t2',
  '2\tDik üçgende trigonometrik oranlar ve özdeşlikler\t15\t10',
  '3\tÜçgenin yardımcı elemanlarının özellikleri\t14\t14',
  '4\tÜçgenin yardımcı elemanlarının özellikleri\t16\t4',
  '5\tKenar ve yüksekliğe bağlı alan değişimi\t20\t6',
  '6\tSinüs ve kosinüs teoremlerini doğrulama/ispatlama\t20\t20',
].join('\n')

describe('soru dökümü yapıştırma', () => {
  it('OYSS tablosu 6 soru üretir ve toplam 56 ile tutar', () => {
    const rows = parseExamPaste(OYSS)
    expect(rows.every(r => r.ok)).toBe(true)
    const qs = rows.flatMap(r => (r.ok ? [r.question] : []))
    expect(qs).toHaveLength(6)
    expect(questionTotals(qs)).toEqual({ got: 56, max: 100 })
  })
  it('ondalık virgül okunur; bozuk satır hata olur, diğerleri kalır', () => {
    const rows = parseExamPaste('1\tA\t10\t7,5\n2\tB\tx\t3\n3\tC\t5\t9')
    expect(rows[0]).toMatchObject({ ok: true, question: { points: 7.5 } })
    expect(rows[1]).toMatchObject({ ok: false, error: 'En yüksek puan ve alınan puan bulunamadı.' })
    expect(rows[2]).toMatchObject({ ok: false, error: 'Alınan puan 0 ile en yüksek puan arasında olmalı.' })
  })
  it('OYSS birleştirilmiş hücreleri: araya giren boş sütunlar okumayı bozmaz (05.12 canlı hata)', () => {
    const real = [
      '1\tDik Üçgende Trigonometrik Oranlara (Sinüs, Kosinüs, Tanjant, Kotanjant) ve Trigonometrik Özdeşliklere İlişkin Çıkarım Yapabilme\t\t\t15\t2',
      '2\tDik Üçgende Trigonometrik Oranlara (Sinüs, Kosinüs, Tanjant, Kotanjant) ve Trigonometrik Özdeşliklere İlişkin Çıkarım Yapabilme\t\t\t15\t10',
      '3\tÜçgenin Yardımcı Elemanlarının Özellikleri ile İlgili Çıkarım Yapabilme\t\t14\t14',
      '4\t\tÜçgenin Yardımcı Elemanlarının Özellikleri ile İlgili Çıkarım Yapabilme\t16\t4\t',
      '5\tÜçgenin Bir Kenarı ve O Kenara Ait Yüksekliğinin Değişimine Bağlı Olarak Alanının Değişimine İlişkin Çıkarım Yapabilme\t\t20\t6',
      '6\tSinüs ve Kosinüs Teoremlerini Doğrulayabilme veya İspatlayabilme\t\t\t20\t20\tKonu tekrarı önerilir',
    ].join('\n')
    const qs = parseExamPaste(real).flatMap(r => (r.ok ? [r.question] : []))
    expect(qs).toHaveLength(6)
    expect(questionTotals(qs)).toEqual({ got: 56, max: 100 })
    expect(qs[0].outcomeText).toMatch(/^Dik Üçgende Trigonometrik/)
    expect(qs[5].recommendationText).toBe('Konu tekrarı önerilir')
  })
  it('hücre içi satır kırılması (tırnaklı, çok satırlı) önceki satıra eklenir', () => {
    const qs = parseExamPaste('Soru No\tÖğrenme Çıktısı\tEn Yüksek\tAlınan\n1\t"Dik Üçgende Trigonometrik Oranlara\nİlişkin Çıkarım Yapabilme"\t15\t2\n2\tAlan\t20\t6').flatMap(r =>
      r.ok ? [r.question] : []
    )
    expect(qs).toHaveLength(2)
    expect(qs[0].outcomeText).toBe('Dik Üçgende Trigonometrik Oranlara İlişkin Çıkarım Yapabilme')
  })
  it('OYSS raporunun TAMAMI kopyalanınca: bilgi satırları ve TOPLAM atlanır, öneriler sorulara bağlanır (05.12 gerçek dosya)', () => {
    const T1 = 'Dik Üçgende Trigonometrik Oranlara (Sinüs, Kosinüs, Tanjant, Kotanjant) ve Trigonometrik Özdeşliklere İlişkin Çıkarım Yapabilme'
    const T2 = 'Üçgenin Yardımcı Elemanlarının Özellikleri ile İlgili Çıkarım Yapabilme'
    const T3 = 'Üçgenin Bir Kenarı ve O Kenara Ait Yüksekliğinin Değişimine Bağlı Olarak Alanının Değişimine İlişkin Çıkarım Yapabilme'
    const T4 = 'Sinüs ve Kosinüs Teoremlerini Doğrulayabilme veya İspatlayabilme'
    const sheet = [
      '2026-2027 Eğitim-Öğretim Yılı Matematik 1. Dönem 1. Ortak Yazılı Sınavı Öğrenci Raporu\t\t\t\t\t\t',
      '',
      'ÖĞRENCİ BİLGİLERİ\t\t\t\t\t\t',
      'Öğrenci Adı\tDoğa Uysal\t\t\tSınıf / Şube\t10. Sınıf\t',
      'Sınav\t1. Dönem 1. Ortak Yazılı Sınavı\t\t\tToplam Puan\t56\t',
      'SORU BAZLI PERFORMANS\t\t\t\t\t\t',
      'Soru No\tÖğrenme Çıktısı\t\tMaksimum Puan\tÖğrencinin Puanı\t\t',
      `1\t${T1}\t\t15\t2\t\t`,
      `2\t${T1}\t\t15\t10\t\t`,
      `3\t${T2}\t\t14\t14\t\t`,
      `4\t${T2}\t\t16\t4\t\t`,
      `5\t${T3}\t\t20\t6\t\t`,
      `6\t${T4}\t\t20\t20\t\t`,
      'TOPLAM\t\t\t100\t56\t\t',
      'ÖĞRENME ÇIKTISI BAZLI PERFORMANS\t\t\t\t\t\t',
      '\tÖğrenme Çıktısı\tSoru Sayısı\tMaks. Puan\tAlınan Puan\tBaşarı (%)\tÖğrencinin Durumu ve Öneri',
      `${T1}\t\t2\t30\t12\t40%\tBu öğrenme çıktısıyla ilgili eksiklerini gözden geçirip daha çok örnek çöz.`,
      `${T2}\t\t2\t30\t18\t60%\tBu öğrenme çıktısına yönelik temel becerileri sergiledin.`,
      `${T3}\t\t1\t20\t6\t30%\tBu öğrenme çıktısıyla ilgili eksiklerini gözden geçir.`,
      `${T4}\t\t1\t20\t20\t100%\tBu öğrenme çıktısına yönelik beklenen başarı düzeyine ulaştın.`,
    ].join('\n')
    const rows = parseExamPaste(sheet)
    expect(rows.every(r => r.ok)).toBe(true)
    const qs = rows.flatMap(r => (r.ok ? [r.question] : []))
    expect(qs.map(q => q.questionNo)).toEqual([1, 2, 3, 4, 5, 6])
    expect(questionTotals(qs)).toEqual({ got: 56, max: 100 })
    expect(qs[5].outcomeText).toBe(T4)
    expect(qs[0].recommendationText).toMatch(/^Bu öğrenme çıktısıyla ilgili eksiklerini/)
    expect(qs[5].recommendationText).toMatch(/beklenen başarı düzeyine ulaştın/)
  })
  it('sekmesiz (boşluklu) yapıştırma da okunur', () => {
    const qs = parseExamPaste('1  Dik Üçgende Trigonometrik Oranlar   15   2\n2. Sinüs Teoremi 20 20').flatMap(r => (r.ok ? [r.question] : []))
    expect(qs.map(q => [q.questionNo, q.maxPoints, q.points])).toEqual([
      [1, 15, 2],
      [2, 20, 20],
    ])
    expect(qs[0].outcomeText).toBe('Dik Üçgende Trigonometrik Oranlar')
  })
  it('alınanı boş soru varsa toplam bilinmiyor (boş, sıfır değildir)', () => {
    expect(questionTotals([{ maxPoints: 10, points: null }, { maxPoints: 10, points: 5 }])).toEqual({ got: null, max: 20 })
  })
})

describe('kapsam önerisi', () => {
  const items = [
    { topicId: 't1', name: 'Dik Üçgende Trigonometrik Oranlar ve Özdeşlikler', startDate: '2026-09-14', endDate: '2026-09-27' },
    { topicId: 't2', name: 'Üçgenin Yardımcı Elemanları ve Alan', startDate: '2026-09-28', endDate: '2026-10-11' },
    { topicId: 't3', name: 'Sinüs-Kosinüs Teoremleri ve Üçgen Problemleri', startDate: '2026-10-12', endDate: '2026-10-25' },
    { topicId: 't4', name: 'İki Kategorik Değişken', startDate: '2026-10-26', endDate: '2026-11-01' },
    { topicId: 't5', name: 'Sonraki Konu', startDate: '2026-11-02', endDate: '2026-11-15' },
  ]
  it('kabul testi: 05.11.2026 sınavında 1-3. konular işaretli gelir', () => {
    expect(suggestScope(items, '2026-11-05').filter(s => s.suggested).map(s => s.topicId)).toEqual(['t1', 't2', 't3'])
  })
})

describe('sonuç kaydı', () => {
  function db() {
    const calls: { table: string; op: string; payload?: unknown }[] = []
    const from = (table: string) => {
      const q = {
        update: (p: unknown) => (calls.push({ table, op: 'update', payload: p }), q),
        delete: () => (calls.push({ table, op: 'delete' }), q),
        insert: (p: unknown) => (calls.push({ table, op: 'insert', payload: p }), Promise.resolve({ error: null })),
        eq: () => Promise.resolve({ error: null }),
      }
      return q
    }
    return { client: { from } as unknown as SupabaseClient, calls }
  }
  const EXAM = '11111111-1111-4111-8111-111111111111'
  it('yalnız puanla kayıt olur; ortalama boşsa null kalır, döküme dokunulmaz', async () => {
    const d = db()
    expect(await saveExamResult(d.client, 'ws', { examId: EXAM, score: 56, classAverage: null, source: 'manual' })).toEqual({ success: true, warning: undefined })
    expect(d.calls).toEqual([{ table: 'student_exams', op: 'update', payload: { score: 56, class_average: null, source: 'manual' } }])
  })
  it('döküm puanla tutmazsa kaydedilir ama uyarı döner', async () => {
    const d = db()
    const r = await saveExamResult(d.client, 'ws', {
      examId: EXAM,
      score: 60,
      classAverage: null,
      source: 'OYSS',
      questions: [{ questionNo: 1, outcomeText: null, maxPoints: 100, points: 56, recommendationText: null }],
    })
    expect(r).toMatchObject({ success: true, warning: 'Soru dökümünün toplamı (56) puanla (60) tutmuyor; kontrol edin.' })
  })
  it('resmî çıktı yalnız gönderildiyse yazılır; ham kod metinden ayrıştırılır (188)', async () => {
    const OUT = '22222222-2222-4222-8222-222222222222'
    const base = { examId: EXAM, score: 30, classAverage: null, source: 'OYSS' as const }
    const q = { questionNo: 1, outcomeText: 'MAT.10.1.2 Üçgenin yardımcı elemanları', maxPoints: 30, points: 30, recommendationText: null }
    const withOutcome = db()
    await saveExamResult(withOutcome.client, 'ws', { ...base, questions: [{ ...q, outcomeId: OUT }] })
    const ins = withOutcome.calls.find(c => c.op === 'insert')!.payload as Record<string, unknown>[]
    expect(ins[0]).toMatchObject({ outcome_id: OUT, outcome_code: 'MAT.10.1.2' })
    const legacy = db()
    await saveExamResult(legacy.client, 'ws', { ...base, questions: [q] })
    const ins2 = legacy.calls.find(c => c.op === 'insert')!.payload as Record<string, unknown>[]
    expect(ins2[0]).not.toHaveProperty('outcome_id')
    expect(ins2[0]).not.toHaveProperty('outcome_code')
  })
  it('puan zorunlu; aynı soru iki kez olamaz', async () => {
    const d = db()
    expect((await saveExamResult(d.client, 'ws', { examId: EXAM, score: undefined as never, classAverage: null, source: 'manual' })).error).toBe('Puanı girin.')
    const q = { questionNo: 1, outcomeText: null, maxPoints: 10, points: 5, recommendationText: null }
    expect((await saveExamResult(d.client, 'ws', { examId: EXAM, score: 10, classAverage: null, source: 'OYSS', questions: [q, q] })).error).toBe(
      'Aynı soru numarası iki kez girilmiş.'
    )
  })
})

describe('soru grupları (Ekran 3 şeridi)', () => {
  it('ardışık aynı çıktı/konu tek grup; öneri bir kez', () => {
    const qs = parseExamPaste(OYSS).flatMap(r => (r.ok ? [r.question] : []))
    const g = groupQuestions(qs.map(q => ({ ...q, recommendationText: q.questionNo <= 2 ? 'Gözden geçir' : null })))
    expect(g.map(x => [x.range, x.got, x.max])).toEqual([
      ['1–2', 12, 30],
      ['3–4', 18, 30],
      ['5', 6, 20],
      ['6', 20, 20],
    ])
    expect(g[0].recommendationText).toBe('Gözden geçir')
  })
  it('aynı konuya bağlı farklı çıktılar ayrı kalır; çıktısızda konuya göre', () => {
    const g = groupQuestions([
      { questionNo: 1, outcomeText: 'A', maxPoints: 10, points: 5, topicId: 't', recommendationText: null },
      { questionNo: 2, outcomeText: 'B', maxPoints: 10, points: 5, topicId: 't', recommendationText: null },
    ])
    expect(g.map(x => [x.range, x.topicId])).toEqual([
      ['1', 't'],
      ['2', 't'],
    ])
    const h = groupQuestions([
      { questionNo: 1, outcomeText: null, maxPoints: 10, points: 5, topicId: 't', recommendationText: null },
      { questionNo: 2, outcomeText: null, maxPoints: 10, points: 5, topicId: 't', recommendationText: null },
    ])
    expect(h.map(x => x.range)).toEqual(['1–2'])
  })
})
