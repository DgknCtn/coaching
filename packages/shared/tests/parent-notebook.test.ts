import { describe, expect, it } from 'vitest'
import { parentNotebookLines } from '../src/parent-notebook'

const bos = { questions_7d: 0, net_7d: 0, active_days_7d: 0, reviews_7d: 0, in_review: 0, learned: 0, top_reason: null }

describe('parentNotebookLines — veliye soru çözümü', () => {
  it('kayıt yoksa dört sıfır değil tek cümle', () => {
    expect(parentNotebookLines(bos)).toEqual(['Bu hafta soru kaydı girilmedi.'])
  })
  it('kaydı sade söyler', () => {
    expect(parentNotebookLines({ ...bos, questions_7d: 120, net_7d: 86.25, active_days_7d: 4, in_review: 3, learned: 2 })).toEqual([
      'Son 7 günde 4 gün çalışıp 120 soru çözdü, 86,25 net.',
      '2 hatasını öğrendi, 3 hatası tekrarda.',
    ])
  })
  it('hata nedeni on kayıttan önce söylenmez: iki yanlış bir eğilim değildir', () => {
    expect(parentNotebookLines({ ...bos, in_review: 9, top_reason: 'dikkatsizlik' })).toHaveLength(2)
    expect(parentNotebookLines({ ...bos, in_review: 9, learned: 1, top_reason: 'dikkatsizlik' }).at(-1)).toBe('En çok dikkat gerektiren sorularda takılıyor.')
  })
})
