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

const NUM_RE = /^\d+(?:[.,]\d+)?$/

/**
 * Bir satırı hücrelere ayırır. Excel sekmeyle ayırır ve OYSS'nin
 * birleştirilmiş hücreleri araya BOŞ sütunlar sokar ("1\tMetin\t\t\t15\t2").
 * Sekme yoksa (tarayıcıdan ya da PDF'ten kopyalama) satır boşluklarla
 * okunur: baştaki sayı soru no, sondaki iki sayı puanlar.
 */
function splitCells(raw: string): string[] {
  if (raw.includes('\t')) return raw.split('\t').map(c => c.trim()).filter(c => c !== '')
  const m = /^\s*(\d+)[.)]?\s+(.+?)\s+(\d+(?:[.,]\d+)?)\s+(\d+(?:[.,]\d+)?|-)\s*$/.exec(raw)
  return m ? [m[1], m[2], m[3], m[4]] : raw.trim().split(/\s{2,}/)
}

const QUESTION_START = /^\s*\d+[.)]?(\t|\s)/

/** Soru satırı tamam mı: soru numarasından sonra en az iki sayısal hücre. */
function complete(raw: string): boolean {
  return splitCells(raw).slice(1).filter(c => NUM_RE.test(c) || c === '-').length >= 2
}

/**
 * Mantıksal satırlar (OYSS "Öğrenci Raporu", 05.12 gerçek dosya):
 *   * Soru satırı numarayla başlar. Excel, içinde satır kırılması olan
 *     hücreyi tırnaklı ve ÇOK SATIRLI kopyalar; puanları henüz gelmemiş
 *     (tamamlanmamış) soru satırına sonraki satır eklenir.
 *   * Tamamlanmış sorudan sonraki numarasız satırlar ("TOPLAM", başlıklar,
 *     "Öğrenme çıktısı bazlı performans" tablosu) soruya EKLENMEZ; ayrı
 *     satır olarak kalır ve öneri metni için okunur.
 */
function logicalLines(text: string): { line: number; raw: string; question: boolean }[] {
  const out: { line: number; raw: string; question: boolean }[] = []
  text.split(/\r?\n/).forEach((raw, i) => {
    if (!raw.trim()) return
    const clean = raw.replace(/"/g, '')
    const last = out[out.length - 1]
    if (QUESTION_START.test(clean)) out.push({ line: i + 1, raw: clean, question: true })
    else if (last?.question && !complete(last.raw)) last.raw += ' ' + clean.trim()
    else out.push({ line: i + 1, raw: clean, question: false })
  })
  return out
}

const norm = (s: string) => s.toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim()

/**
 * OYSS'nin "Öğrenme çıktısı bazlı performans" tablosu: ilk hücre öğrenme
 * çıktısı, son metin hücresi "Öğrencinin Durumu ve Öneri". Öneri, aynı
 * öğrenme çıktısındaki sorulara bağlanır (EBA etiketiyle gösterilir).
 */
function recommendations(lines: { raw: string; question: boolean }[]): Map<string, string> {
  const out = new Map<string, string>()
  for (const l of lines) {
    if (l.question) continue
    const cells = splitCells(l.raw)
    if (cells.length < 3 || !cells.some(c => NUM_RE.test(c))) continue
    const text = [...cells].reverse().find(c => !NUM_RE.test(c) && !/^%?\d+([.,]\d+)?%?$/.test(c) && c.length >= 15)
    if (text && text !== cells[0]) out.set(norm(cells[0]), text.slice(0, 1000))
  }
  return out
}

export function parseExamPaste(text: string): ExamPasteRow[] {
  const out: ExamPasteRow[] = []
  const lines = logicalLines(text)
  const recs = recommendations(lines)
  lines.filter(l => l.question).forEach(({ line, raw }) => {
    const cells = splitCells(raw)
    // SÜTUN SIRASINA BAĞLI DEĞİL: ilk sayı soru no; ondan sonraki sayısal
    // hücrelerin İLK İKİSİ en yüksek ve alınan puan; aradaki metin öğrenme
    // çıktısı; puanlardan sonraki metin (varsa) OYSS'nin öneri metni.
    const rest = cells.slice(1)
    const numIdx = rest.map((c, j) => (NUM_RE.test(c) || c === '-' ? j : -1)).filter(j => j >= 0)
    if (numIdx.length < 2) {
      out.push({ ok: false, line, raw, error: 'En yüksek puan ve alınan puan bulunamadı.' })
      return
    }
    const [iMax, iGot] = numIdx
    const questionNo = Number(cells[0].replace(/[.)]$/, ''))
    const maxPoints = num(rest[iMax])
    const points = num(rest[iGot])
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
    const outcome = rest.slice(0, iMax).join(' ').trim()
    const recommendation = rest.slice(iGot + 1).join(' ').trim() || (outcome ? recs.get(norm(outcome)) : undefined) || ''
    out.push({
      ok: true,
      line,
      question: {
        questionNo,
        outcomeText: outcome ? outcome.slice(0, 500) : null,
        maxPoints,
        points,
        recommendationText: recommendation ? recommendation.slice(0, 1000) : null,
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

export interface QuestionGroup {
  /** Aynı öğrenme çıktısı (çıktı yoksa aynı konu). */
  key: string
  topicId: string | null
  outcomeText: string | null
  questionNos: number[]
  /** "1–2", "5" */
  range: string
  got: number | null
  max: number
  recommendationText: string | null
}

/**
 * Soru dökümünü ARDIŞIK ve aynı öğrenme çıktısına ait gruplara ayırır
 * (Revize 3.0 · Ekran 3: "1-2 · Trigonometri 12/30", "5 · Alan değişimi
 * 6/20"). Gruplama konuya göre DEĞİL: aynı konuya bağlanan iki farklı
 * çıktı ayrı kalır ve ayrı düzeltilebilir. Çıktısı olmayan soruda konu,
 * o da yoksa soru numarası anahtardır. OYSS önerisi grup başına bir kez.
 */
export function groupQuestions<Q extends { questionNo: number; outcomeText: string | null; maxPoints: number; points: number | null; topicId?: string | null; recommendationText: string | null }>(
  questions: readonly Q[]
): QuestionGroup[] {
  const key = (q: Q) =>
    q.outcomeText
      ? `o:${q.outcomeText.toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim()}`
      : q.topicId
        ? `t:${q.topicId}`
        : `#${q.questionNo}`
  const groups: QuestionGroup[] = []
  for (const q of [...questions].sort((a, b) => a.questionNo - b.questionNo)) {
    const k = key(q)
    const last = groups[groups.length - 1]
    if (last && last.key === k) {
      last.questionNos.push(q.questionNo)
      last.max += q.maxPoints
      last.got = last.got === null || q.points === null ? null : last.got + q.points
      last.recommendationText ??= q.recommendationText
      // Grupta konusu farklı soru varsa grup "tek konu" sayılmaz.
      if (last.topicId !== (q.topicId ?? null)) last.topicId = null
      continue
    }
    groups.push({
      key: k,
      topicId: q.topicId ?? null,
      outcomeText: q.outcomeText,
      questionNos: [q.questionNo],
      range: '',
      got: q.points,
      max: q.maxPoints,
      recommendationText: q.recommendationText,
    })
  }
  for (const g of groups) {
    const a = g.questionNos[0]
    const b = g.questionNos[g.questionNos.length - 1]
    g.range = a === b ? String(a) : `${a}–${b}`
  }
  return groups
}
