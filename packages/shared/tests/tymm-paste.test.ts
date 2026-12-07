import { describe, expect, it } from 'vitest'
import { parseTymmPaste } from '../src/tymm-paste'
import { nodeLabel, parseOutcomeCode } from '../src/curriculum-catalog'

const MAT10 = { codePrefix: 'MAT', grade: 10 }

describe('TYMM yapıştırma', () => {
  it('tema satırları, kodlu çıktılar, a/b/c ve kırık satırlar', () => {
    const r = parseTymmPaste(
      [
        '1. TEMA: GEOMETRİK ŞEKİLLER\t36 ders saati',
        '2. Tema: İstatistiksel Araştırma Süreci (24 saat)',
        'MAT.10.1.1. Üçgende açılar ve kenarlar arasındaki',
        'ilişkiler hakkında çıkarım yapabilme',
        'a) Üçgende açı-kenar bağıntılarını',
        'inceler.',
        'b) Üçgen eşitsizliğini kullanır.',
        'MAT.10.1.2 Üçgenin yardımcı elemanlarının özellikleri ile ilgili çıkarım yapabilme',
        'MAT.10.2.1 Araştırma sorusu oluşturabilme',
      ].join('\n'),
      MAT10
    )
    expect(r.errors).toEqual([])
    expect(r.themes).toEqual([
      { ord: 1, name: 'Geometrik Şekiller', hours: 36 },
      { ord: 2, name: 'İstatistiksel Araştırma Süreci', hours: 24 },
    ])
    expect(r.outcomes.map(o => [o.code, o.themeOrd, o.ord])).toEqual([
      ['MAT.10.1.1', 1, 1],
      ['MAT.10.1.2', 1, 2],
      ['MAT.10.2.1', 2, 1],
    ])
    expect(r.outcomes[0].text).toBe('Üçgende açılar ve kenarlar arasındaki ilişkiler hakkında çıkarım yapabilme')
    expect(r.outcomes[0].processItems).toEqual([
      { key: 'a', text: 'Üçgende açı-kenar bağıntılarını inceler.' },
      { key: 'b', text: 'Üçgen eşitsizliğini kullanır.' },
    ])
  })

  it('başka dersin kodu ve bağlamsız satır hata olarak işaretlenir', () => {
    const r = parseTymmPaste('Başlıksız satır\n1. Tema: Geometrik Şekiller\nMAT.9.1.1 Dokuzuncu sınıf\nFİZ.10.1.1 Fizik', MAT10)
    expect(r.errors.map(e => e.line)).toEqual([1, 3, 4])
    expect(r.outcomes).toEqual([])
  })

  it('teması yapıştırılmamış çıktı uyarılır', () => {
    const r = parseTymmPaste('MAT.10.3.1 Sayılar', MAT10)
    expect(r.outcomes).toHaveLength(1)
    expect(r.errors[0].error).toMatch(/3\. tema/)
  })
})

describe('çıktı kodu', () => {
  it('metin içindeki kodu bulur', () => {
    expect(parseOutcomeCode('MAT.10.1.2. Üçgenin Yardımcı Elemanları')).toMatchObject({ code: 'MAT.10.1.2', grade: 10, themeOrd: 1, outcomeOrd: 2 })
    expect(parseOutcomeCode('Kodsuz çıktı')).toBeNull()
  })
  it('etiket: metin yoksa beklendiği yazılır; çıktısız düğüm tema artığıdır', () => {
    expect(nodeLabel({ ord: 1, name: 'Geometrik Şekiller' }, { code: 'MAT.10.1.1', text: null })).toBe('MAT.10.1.1 — (metin bekleniyor)')
    expect(nodeLabel({ ord: 1, name: 'Geometrik Şekiller' }, null)).toBe('1. Tema — karma / tekrar sayfaları')
  })
})
