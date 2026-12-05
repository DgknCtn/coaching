// SINAV SORU DÖKÜMÜ YAPIŞTIRMA (İz Revize 3.0 · Ekran 2).
//
// Okulun OYSS raporundaki soru tablosu Excel'den kopyalanıp yapıştırılır;
// her satır sekmeyle ayrılmış hücrelerdir:
//
//   Soru No | Öğrenme Çıktısı | En Yüksek Puan | Alınan Puan | (Öneri)
//
// Başlık satırı ve boş satırlar atlanır; ondalık virgül kabul edilir.
// Okunamayan satır HATA olarak işaretlenir, diğerleri kaybolmaz. Dosyanın
// kendisinin okunması bu paketin kapsamı dışında (dosya yalnız ek).

export interface ExamQuestionInput {
  questionNo: number
  outcomeText: string | null
  maxPoints: number
  points: number | null
  recommendationText: string | null
}

export type ExamPasteRow = { ok: true; line: number; question: ExamQuestionInput } | { ok: false; line: number; raw: string; error: string }

function num(cell: string | undefined): number | null {
  const s = (cell ?? '').trim().replace(/\s/g, '').replace(',', '.')
  if (s === '' || s === '-') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : NaN
}

export function parseExamPaste(text: string): ExamPasteRow[] {
  const out: ExamPasteRow[] = []
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1
    if (!raw.trim()) return
    const cells = raw.split('\t').map(c => c.trim())
    // Başlık: ilk hücre sayı değilse ("Soru No", "Soru").
    if (i === 0 && !/^\d+$/.test(cells[0] ?? '')) return
    if (cells.length < 4) {
      out.push({ ok: false, line, raw, error: 'Soru no, öğrenme çıktısı, en yüksek puan ve alınan puan sütunları gerekli.' })
      return
    }
    const questionNo = Number(cells[0])
    const maxPoints = num(cells[2])
    const points = num(cells[3])
    if (!Number.isInteger(questionNo) || questionNo < 1 || questionNo > 200) {
      out.push({ ok: false, line, raw, error: 'Soru numarası okunamadı.' })
      return
    }
    if (maxPoints === null || Number.isNaN(maxPoints) || maxPoints <= 0) {
      out.push({ ok: false, line, raw, error: 'En yüksek puan okunamadı.' })
      return
    }
    if (points !== null && (Number.isNaN(points) || points < 0 || points > maxPoints)) {
      out.push({ ok: false, line, raw, error: 'Alınan puan 0 ile en yüksek puan arasında olmalı.' })
      return
    }
    out.push({
      ok: true,
      line,
      question: {
        questionNo,
        outcomeText: cells[1] ? cells[1].slice(0, 500) : null,
        maxPoints,
        points,
        recommendationText: cells[4] ? cells[4].slice(0, 1000) : null,
      },
    })
  })
  return out
}

/** Dökümün toplamı: alınan ve en yüksek. Alınanı bilinmeyen soru varsa alınan null. */
export function questionTotals(questions: readonly { maxPoints: number; points: number | null }[]) {
  const max = questions.reduce((s, q) => s + q.maxPoints, 0)
  const unknown = questions.some(q => q.points === null)
  const got = unknown ? null : questions.reduce((s, q) => s + (q.points ?? 0), 0)
  return { got, max }
}
