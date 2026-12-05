import { describe, expect, it } from 'vitest'
import { buildBulkRows, contentWords, sameStem, scopeTier, suggestTopicForOutcome, suggestTopics } from '@/lib/topic-relevance'

const scope = (name: string, subject: string | null = null, levelExam: string | null = null) => ({ id: name, name, subject, levelExam })

describe('kapsam kademesi (2a)', () => {
  const ayt = { subject: 'Matematik', levelExam: 'AYT' }
  it('alanları boş kapsamlarda bilgi addan okunur', () => {
    expect(scopeTier(scope('AYT Matematik'), ayt)).toBe('primary')
    expect(scopeTier(scope('TYT Matematik'), ayt)).toBe('related')
    expect(scopeTier(scope('10. Sınıf Matematik'), ayt)).toBe('related')
    expect(scopeTier(scope('AYT Geometri'), ayt)).toBe('related')
    expect(scopeTier(scope('AYT Din Kültürü'), ayt)).toBe('other')
    expect(scopeTier(scope('AYT Coğrafya'), ayt)).toBe('other')
  })
  it('alanlar doluysa alanlar da sayılır; sınıf düzeyi seviye olarak eşleşir', () => {
    expect(scopeTier(scope('Sayılar', 'Matematik', '10. Sınıf'), { subject: 'Matematik', levelExam: '10. Sınıf' })).toBe('primary')
    expect(scopeTier(scope('9. Sınıf Matematik'), { subject: 'Matematik', levelExam: '10. Sınıf' })).toBe('related')
  })
  it('geometri kitabında geometri kapsamı birincil, matematik ilgili', () => {
    const g = { subject: 'Geometri', levelExam: 'TYT' }
    expect(scopeTier(scope('TYT Geometri'), g)).toBe('primary')
    expect(scopeTier(scope('TYT Matematik'), g)).toBe('related')
  })
  it('seviyesiz kitapta dersin kendisi birincil; dersi bilinmeyen kitapta hepsi diğer', () => {
    expect(scopeTier(scope('TYT Fizik'), { subject: 'Fizik', levelExam: null })).toBe('primary')
    expect(scopeTier(scope('TYT Fizik'), { subject: null, levelExam: null })).toBe('other')
  })
})

describe('konu önerisi (2b)', () => {
  const topics = [
    { id: 'a', name: 'Üçgende Açılar', tier: 'primary' as const },
    { id: 'b', name: 'Dik Üçgende Trigonometrik Oranlar ve Özdeşlikler', tier: 'primary' as const },
    { id: 'c', name: 'Trigonometrik Fonksiyonlar', tier: 'primary' as const },
    { id: 'd', name: 'Türev', tier: 'primary' as const },
    { id: 'e', name: 'Osmanlı Devleti', tier: 'other' as const },
  ]
  it('belgedeki örnek ilk sırada', () => {
    const s = suggestTopics('Dik Üçgende Trigonometri', topics)
    expect(s[0].topic.id).toBe('b')
    expect(s[0].strong).toBe(true)
    // yalnız tek ortak sözcüğü olanlar (ör. "Üçgende Açılar") en fazla ZAYIF öneri
    expect(s.filter(x => x.topic.id !== 'b').every(x => !x.strong)).toBe(true)
  })
  it('ekler köke indirgenir; sayı ve yapı sözcükleri yok sayılır', () => {
    expect(sameStem('trigonometri', 'trigonometrik')).toBe(true)
    expect(sameStem('dik', 'dikdortgen')).toBe(false)
    expect(contentWords('05. Bölüm - Türev Testi 3')).toEqual(['turev'])
    expect(suggestTopics('05. Bölüm - Türevin Uygulamaları', topics)[0]?.topic.id).toBe('d')
  })
  it('ilgisiz adda öneri yok; diğer kademe yalnız tam karşılamada', () => {
    expect(suggestTopics('Karma Test 4', topics)).toEqual([])
    expect(suggestTopics('Olasılık', topics)).toEqual([])
    expect(suggestTopics('Osmanlı Kültür ve Medeniyeti', topics)).toEqual([])
    // Revize 2.0.1 §3: dersi bilinen kitapta (birincil kapsam var) diğer kademe hiç önerilmez
    expect(suggestTopics('Osmanlı Devleti', topics)).toEqual([])
    expect(suggestTopics('Osmanlı Devleti', topics.filter(t => t.tier === 'other'))[0]?.topic.id).toBe('e')
  })
  it('bölüm kodları ve kısaltmalar sayılmaz (Parkur 10 canlı verisi)', () => {
    const real = [
      { id: 'k', name: 'Karesel Fonksiyon ve Dönüşümleri', tier: 'primary' as const },
      { id: 'k2', name: 'Karekök Fonksiyonu ve Dönüşümleri', tier: 'primary' as const },
      { id: 't', name: 'Dik Üçgende Trigonometrik Oranlar ve Özdeşlikler', tier: 'primary' as const },
    ]
    expect(contentWords('T4 |B7· Nicelikler ve D. (Karesel Fonksiyon)')).toEqual(['nicelikler', 'karesel', 'fonksiyon'])
    expect(suggestTopics('T4 |B7· Nicelikler ve D. (Karesel Fonksiyon)', real)[0]?.topic.id).toBe('k')
    expect(suggestTopics('T1 |B1· Ge.Şek. Dik Üçgende Trigonometri', real)[0]?.topic.id).toBe('t')
    const ebob = [{ id: 'e', name: 'EBOB-EKOK ve Problemleri', tier: 'primary' as const }]
    expect(suggestTopics('T3 |B5· Sayılar (OBEB-OKEK)', ebob)[0]?.topic.id).toBe('e')
  })
  it('kitabın kendi kapsamı birebir eşleşen başka kapsamın önünde', () => {
    const t = [
      { id: 'tyt-alan', name: 'Üçgende alan', tier: 'related' as const },
      { id: 'ten-alan', name: 'Üçgenin Yardımcı Elemanları ve Alan', tier: 'primary' as const },
      { id: 'tyt-bol', name: 'Bölünebilme Kuralları', tier: 'related' as const },
      { id: 'ten-bol', name: 'Bölünebilme ve Kalan Problemleri', tier: 'primary' as const },
    ]
    expect(suggestTopics('T1 |B3· Ge.Şek. Üçgende Alan', t)[0].topic.id).toBe('ten-alan')
    const bol = suggestTopics('T3 |B6· Sayılar (Bölünebilme Kuralları)', t)
    expect(bol[0].topic.id).toBe('ten-bol')
    expect(bol[0].strong).toBe(false) // tek ortak sözcük: zayıf öneri
    expect(suggestTopics('T1 |B3· Ge.Şek. Üçgende Alan', t)[0].strong).toBe(true)
    // Revize 3.0 · Ekran 6: kitabın kendi düzeyi biliniyorsa başka düzeyden öneri yok
    expect(suggestTopics('T1 |B3· Ge.Şek. Üçgende Alan', t).map(x => x.topic.id)).toEqual(['ten-alan'])
  })
  it('Revize 2.0.1: dersi bilinen kitapta başka dersten öneri yok; aynı ad bir kez', () => {
    const ergi = [
      { id: 'dizi', name: 'Diziler', tier: 'primary' as const },
      { id: 'k1', name: 'Elektron Dizilimi', tier: 'other' as const },
      { id: 'k2', name: 'Elektron Dizilimi', tier: 'other' as const },
    ]
    expect(suggestTopics('Diziler', ergi).map(x => x.topic.id)).toEqual(['dizi'])
    const onlyOther = ergi.slice(1)
    // dersi bilinmeyen kitapta (hiç birincil/ilgili kapsam yok) eski davranış; ama tekrar yok
    expect(suggestTopics('Elektron Dizilimi', onlyOther).map(x => x.topic.id)).toEqual(['k1'])
    const dup = [
      { id: 'a', name: 'Türev', tier: 'primary' as const },
      { id: 'b', name: 'Türev', tier: 'related' as const },
    ]
    expect(suggestTopics('Türev', dup).map(x => x.topic.id)).toEqual(['a'])
  })
  it('en fazla 3 öneri', () => {
    const kinds = ['Doğrusal', 'Karesel', 'Üstel', 'Logaritmik', 'Rasyonel', 'Parçalı']
    const many = kinds.map((k, i) => ({ id: String(i), name: `${k} Fonksiyonlar`, tier: 'primary' as const }))
    expect(suggestTopics('Fonksiyonlar', many)).toHaveLength(3)
  })
})

describe('toplu eşleme satırları (2c)', () => {
  const topics = [
    { id: 'turev', name: 'Türev', tier: 'primary' as const },
    { id: 'integral', name: 'İntegral', tier: 'primary' as const },
    { id: 'limit', name: 'Limit ve Süreklilik', tier: 'primary' as const },
  ]
  const sections = [
    { id: 's2', title: 'İntegral', orderIndex: 2, parentId: null, topicIds: ['integral'] },
    { id: 's1', title: '1. Bölüm', orderIndex: 1, parentId: null, topicIds: [] },
    { id: 's1b', title: 'Türev Alma Kuralları', orderIndex: 2, parentId: 's1', topicIds: [] },
    { id: 's1a', title: 'Limit', orderIndex: 1, parentId: 's1', topicIds: [] },
    { id: 's3', title: 'Karma Testler', orderIndex: 3, parentId: null, topicIds: [] },
  ]
  const rows = buildBulkRows(sections, topics)
  it('yalnız yaprak bölümler, kitap sırasıyla; alt bölüm üst adını taşır', () => {
    expect(rows.map(r => r.id)).toEqual(['s1a', 's1b', 's2', 's3'])
    expect(rows[0].parentTitle).toBe('1. Bölüm')
  })
  it('öneriler gösterilir ama hiçbiri ön seçili gelmez (Revize 3.0 · Ekran 6)', () => {
    expect(rows.find(r => r.id === 's1a')!.suggestions.map(t => t.id)).toEqual(['limit'])
    expect(rows.find(r => r.id === 's1b')!.suggestions.map(t => t.id)).toEqual(['turev'])
    expect(rows.find(r => r.id === 's3')!.suggestions).toEqual([])
    expect(rows.every(r => !('preselect' in r))).toBe(true)
    expect(rows.find(r => r.id === 's1a')!.topicIds).toEqual([]) // seçim öğretmenin
  })
})

describe('Kondisyon 10 canlı örnekleri (Revize 3.0 · Ekran 6)', () => {
  const ten = [
    'Dik Üçgende Trigonometrik Oranlar ve Özdeşlikler',
    'Üçgenin Yardımcı Elemanları ve Alan',
    'Sinüs-Kosinüs Teoremleri ve Üçgen Problemleri',
    'Kombinasyon, Seçme ve Pascal Üçgeni',
    'Bayes Teoremi ve Uygulama Problemleri',
    'İki Yönlü Tablolar ve Koşullu Yüzdeler',
    'Ters Fonksiyon ve Grafik İlişkisi',
  ].map((name, i) => ({ id: `t${i}`, name, tier: 'primary' as const }))
  const ids = (title: string) => suggestTopics(title, ten).map(x => x.topic.name)
  it('tek ortak genel sözcük yanlış konu getirmez', () => {
    expect(ids('Üçgende açıortay')).not.toContain('Kombinasyon, Seçme ve Pascal Üçgeni')
    expect(ids('Sinüs teoremi')).not.toContain('Bayes Teoremi ve Uygulama Problemleri')
    expect(ids('Yönlü açı')).not.toContain('İki Yönlü Tablolar ve Koşullu Yüzdeler')
    expect(ids('Açılar arası trig. ilişkiler')).not.toContain('Ters Fonksiyon ve Grafik İlişkisi')
  })
  it('birden çok sözcükle eşleşen doğru konu yine önerilir', () => {
    expect(ids('Sinüs teoremi')[0]).toBe('Sinüs-Kosinüs Teoremleri ve Üçgen Problemleri')
    expect(ids('Dik Üçgende Trigonometri')[0]).toBe('Dik Üçgende Trigonometrik Oranlar ve Özdeşlikler')
  })
})

describe('sınav sorusu → konu (Revize 3.0 · Doğa OYSS)', () => {
  const scope = [
    { id: 't1', name: 'Dik Üçgende Trigonometrik Oranlar ve Özdeşlikler' },
    { id: 't2', name: 'Üçgenin Yardımcı Elemanları ve Alan' },
    { id: 't3', name: 'Sinüs-Kosinüs Teoremleri ve Üçgen Problemleri' },
  ]
  it('uzun OYSS çıktıları doğru konuya önerilir', () => {
    expect(
      suggestTopicForOutcome('Dik Üçgende Trigonometrik Oranlara (Sinüs, Kosinüs, Tanjant, Kotanjant) ve Trigonometrik Özdeşliklere İlişkin Çıkarım Yapabilme', scope)?.id
    ).toBe('t1')
    expect(suggestTopicForOutcome('Üçgenin Yardımcı Elemanlarının Özellikleri ile İlgili Çıkarım Yapabilme', scope)?.id).toBe('t2')
    expect(suggestTopicForOutcome('Sinüs ve Kosinüs Teoremlerini Doğrulayabilme veya İspatlayabilme', scope)?.id).toBe('t3')
  })
  it('belirsizse öneri yok (öğretmen seçer)', () => {
    expect(suggestTopicForOutcome('Olasılık hesaplayabilme', scope)).toBeNull()
  })
})
