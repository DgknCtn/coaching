import { OUTCOME_CODE_RE } from './curriculum-catalog'
import { sameSubject, type ExamSlot, type SchoolCourse } from './exam-slots'

// SINAV KONU DAĞILIMI (207): hangi konudan kaç soru. "Senaryo" yalnız bir
// türdür. Dağılım öğrenciden bağımsızdır; sınava satırları KOPYALANIR.

export const DISTRIBUTION_KINDS = ['meb_senaryo', 'ulke_geneli', 'okul', 'ogretmen'] as const
export type DistributionKind = (typeof DISTRIBUTION_KINDS)[number]
export const DISTRIBUTION_KIND_LABEL: Record<DistributionKind, string> = {
  meb_senaryo: 'MEB senaryosu',
  ulke_geneli: 'Ülke geneli',
  okul: 'Okulun kendi dağılımı',
  ogretmen: 'Öğretmenin kendi listesi',
}

export interface DistributionRow {
  label: string
  themeId: string | null
  outcomeId: string | null
  outcomeCode: string | null
  topicId: string | null
  questions: number
}

export interface ExamDistribution {
  id: string
  workspaceId: string | null
  name: string
  kind: DistributionKind
  schoolYear: string
  grade: number | null
  subject: string
  term: number | null
  examNo: number | null
  scenarioNo: number | null
  examDate: string | null
  source: string | null
  sourceDate: string | null
  active: boolean
  rows: DistributionRow[]
}

/** Sınava yazılan satır. questions null: bilinmiyor (tahmin edilmez). */
export interface ExamRow {
  label: string
  themeId: string | null
  outcomeId: string | null
  outcomeCode: string | null
  topicId: string | null
  questions: number | null
  scenarioHits: number | null
  scenarioTotal: number | null
}

export type RowsMode = 'dagilim' | 'bilinmiyor' | 'elle'

export const totalQuestions = (rows: readonly { questions: number | null }[]) => rows.reduce((s, r) => s + (r.questions ?? 0), 0)

const trDate = (d: string) => d.split('-').reverse().join('.')
/** "MEB, 28.12.2026" */
export const sourceLabel = (d: Pick<ExamDistribution, 'source' | 'sourceDate'>) =>
  [d.source, d.sourceDate ? trDate(d.sourceDate) : null].filter(Boolean).join(', ')

/** Sınavın yazılacağı kaynak: "Senaryo 3 · MEB, 28.12.2026". */
export const distributionLabel = (d: ExamDistribution) =>
  [d.kind === 'meb_senaryo' ? `Senaryo ${d.scenarioNo}` : d.name, sourceLabel(d)].filter(Boolean).join(' · ').slice(0, 200)

/** Bu yazılı için kullanılabilecek dağılımlar. */
export function distributionsFor(
  all: readonly ExamDistribution[],
  q: { course: SchoolCourse; slot: ExamSlot; schoolYear: string }
): ExamDistribution[] {
  return all
    .filter(
      d =>
        d.active &&
        d.schoolYear === q.schoolYear &&
        (d.grade === null || d.grade === q.course.grade) &&
        sameSubject(d.subject, q.course.subject) &&
        (d.term === null || d.term === q.slot.term) &&
        (d.examNo === null || d.examNo === q.slot.examNo)
    )
    .sort(
      (a, b) =>
        DISTRIBUTION_KINDS.indexOf(a.kind) - DISTRIBUTION_KINDS.indexOf(b.kind) ||
        (a.scenarioNo ?? 0) - (b.scenarioNo ?? 0) ||
        a.name.localeCompare(b.name, 'tr')
    )
}

export const rowsFromDistribution = (d: ExamDistribution): ExamRow[] =>
  d.rows.map(r => ({ ...r, scenarioHits: null, scenarioTotal: null }))

/**
 * SENARYO BİLİNMİYOR: her konunun kaç senaryoda çıktığı, en çok çıkan
 * üstte. Soru sayısı TAHMİN EDİLMEZ. Temanın kendi satırı da yazılır
 * (outcomeId null): tema, çıktılarından herhangi biri çıkıyorsa sayılır.
 */
export function unknownScenarioRows(scenarios: readonly ExamDistribution[], themeName: (id: string) => string | undefined): ExamRow[] {
  const total = scenarios.length
  const rows = new Map<string, { row: ExamRow; hits: Set<string>; asked: number }>()
  const add = (key: string, d: ExamDistribution, row: Omit<ExamRow, 'questions' | 'scenarioHits' | 'scenarioTotal'>, asked: number) => {
    let e = rows.get(key)
    if (!e) rows.set(key, (e = { row: { ...row, questions: null, scenarioHits: 0, scenarioTotal: total }, hits: new Set(), asked: 0 }))
    e.hits.add(d.id)
    e.asked += asked
  }
  for (const d of scenarios) {
    for (const r of d.rows) {
      if (r.questions <= 0) continue
      add(`k:${r.outcomeId ?? r.outcomeCode ?? ''}:${r.label.toLocaleLowerCase('tr')}`, d, { label: r.label, themeId: r.themeId, outcomeId: r.outcomeId, outcomeCode: r.outcomeCode, topicId: r.topicId }, r.questions)
      if (r.themeId) {
        add(`t:${r.themeId}`, d, { label: themeName(r.themeId) ?? 'Tema', themeId: r.themeId, outcomeId: null, outcomeCode: null, topicId: null }, r.questions)
      }
    }
  }
  // Eşitlikte senaryolarda daha çok sorulan öne gelir; sayı ekrana yazılmaz.
  return [...rows.values()]
    .sort((a, b) => b.hits.size - a.hits.size || b.asked - a.asked)
    .map(e => ({ ...e.row, scenarioHits: e.hits.size }))
}

/** Bilinmiyor satırları içinde temanın kendi satırı mı? */
export const isThemeRow = (r: ExamRow) => r.themeId !== null && r.outcomeId === null && r.outcomeCode === null && r.scenarioTotal !== null

/** "7 senaryonun 6'sında" */
export function hitsText(hits: number, total: number): string {
  const last: Record<number, string> = { 1: "'inde", 2: "'sinde", 3: "'ünde", 4: "'ünde", 5: "'inde", 6: "'sında", 7: "'sinde", 8: "'inde", 9: "'unda" }
  const tens: Record<number, string> = { 1: "'unda", 2: "'sinde", 3: "'unda", 4: "'ında" }
  const suffix = hits === 0 ? "'ında" : hits % 10 === 0 ? (tens[hits / 10] ?? "'unda") : last[hits % 10]
  return `${total} senaryonun ${hits}${suffix}`
}

// ── EXCEL'DEN YAPIŞTIRMA ─────────────────────────────────────────────
// Başlık satırı tanınır; sütun sırası önemli değil. İki biçim okunur:
//   uzun:  her satırda bir senaryo (Senaryo | Kod | Konu | Soru)
//   geniş: her senaryo ayrı sütun  (Kod | Konu | Senaryo 1 | Senaryo 2 …)
// Atlanan satır yoktur; okunamayan her satır hata listesine düşer.

export interface ImportDefaults {
  schoolYear: string
  subject: string
  source: string
  sourceDate: string
}

export interface ImportItem {
  name: string
  kind: 'meb_senaryo' | 'ulke_geneli'
  schoolYear: string
  grade: number
  subject: string
  term: number
  examNo: number
  scenarioNo: number | null
  examDate: string | null
  source: string
  sourceDate: string
  rows: { label: string; code: string | null; questions: number }[]
}

export interface ImportResult {
  items: ImportItem[]
  rowCount: number
  errors: { line: number; raw: string; error: string }[]
}

type Col = 'grade' | 'subject' | 'term' | 'examNo' | 'scenario' | 'code' | 'label' | 'theme' | 'questions' | 'date' | 'kind' | 'sourceDate'
const HEADERS: [Col, RegExp][] = [
  ['sourceDate', /kaynak.*tarih|yay[ıi]n.*tarih|g[üu]ncelle/],
  ['questions', /soru/],
  ['grade', /s[ıi]n[ıi]f/],
  ['date', /tarih/],
  ['subject', /^ders/],
  ['term', /d[öo]nem/],
  ['scenario', /^senaryo( no| numaras[ıi])?$/],
  ['kind', /^t[üu]r/],
  ['examNo', /yaz[ıi]l[ıi]|^s[ıi]nav/],
  ['code', /kod/],
  ['theme', /tema|[üu]nite/],
  ['label', /konu|[öo][ğg]renme|kazan[ıi]m|[çc][ıi]kt[ıi]/],
]

const firstInt = (s: string) => {
  const m = /\d+/.exec(s)
  return m ? Number(m[0]) : null
}

function parseDate(s: string): string | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const tr = /^(\d{1,2})[./](\d{1,2})[./](\d{4})/.exec(s)
  return tr ? `${tr[3]}-${tr[2].padStart(2, '0')}-${tr[1].padStart(2, '0')}` : null
}

export function parseDistributionPaste(text: string, defaults: ImportDefaults): ImportResult {
  const errors: ImportResult['errors'] = []
  const lines = text.replace(/\r/g, '').split('\n')
  const headAt = lines.findIndex(l => l.trim())
  if (headAt < 0) return { items: [], rowCount: 0, errors }
  const cols = new Map<number, Col>()
  const wide: { at: number; no: number }[] = []
  lines[headAt].split('\t').forEach((raw, at) => {
    const h = raw.trim().toLocaleLowerCase('tr')
    const w = /^(?:senaryo\s*(\d{1,2})|(\d{1,2})\s*\.?\s*senaryo)$/.exec(h)
    if (w) return void wide.push({ at, no: Number(w[1] ?? w[2]) })
    const hit = HEADERS.find(([c, re]) => re.test(h) && ![...cols.values()].includes(c))
    if (hit) cols.set(at, hit[0])
  })
  const has = (c: Col) => [...cols.values()].includes(c)
  const missing = [
    !has('grade') && 'Sınıf',
    !has('examNo') && 'Yazılı',
    !has('label') && !has('code') && 'Konu ya da Kod',
    !has('questions') && wide.length === 0 && 'Soru sayısı',
  ].filter(Boolean)
  if (missing.length) {
    return { items: [], rowCount: 0, errors: [{ line: headAt + 1, raw: lines[headAt], error: `Başlık satırında eksik sütun: ${missing.join(', ')}` }] }
  }

  const items = new Map<string, ImportItem>()
  let rowCount = 0
  lines.slice(headAt + 1).forEach((raw, i) => {
    if (!raw.trim()) return
    const line = headAt + 2 + i
    const fail = (error: string) => void errors.push({ line, raw, error })
    const cells = raw.split('\t').map(c => c.trim())
    const v = Object.fromEntries([...cols].map(([at, c]) => [c, cells[at] ?? ''])) as Partial<Record<Col, string>>
    const grade = firstInt(v.grade ?? '')
    // "1. Dönem 2. Yazılı" tek hücrede de olabilir.
    const cell = (v.examNo ?? '').toLocaleLowerCase('tr')
    const termIn = /([12])\s*\.?\s*d[öo]nem/.exec(cell)
    const term = firstInt(v.term ?? '') ?? (termIn ? Number(termIn[1]) : 1)
    const examNo = firstInt(cell.replace(/([12])\s*\.?\s*d[öo]nem/, ''))
    const code = OUTCOME_CODE_RE.exec(`${v.code ?? ''} ${v.label ?? ''}`)?.[0] ?? null
    const label = (v.label || v.theme || code || '').replace(OUTCOME_CODE_RE, '').replace(/^[\s.:–—-]+/, '').trim() || (code ?? '')
    if (!grade || grade > 12) return fail('Sınıf okunamadı.')
    if (!examNo || examNo > 5 || term < 1 || term > 2) return fail('Dönem ya da yazılı okunamadı.')
    if (!label) return fail('Konu boş.')
    if (code && Number(code.split('.')[1]) !== grade) return fail(`${code} kodu ${grade}. sınıfa ait değil.`)

    const counts: { no: number | null; q: string }[] = wide.length
      ? wide.map(w => ({ no: w.no, q: cells[w.at] ?? '' }))
      : [{ no: /genel/i.test(`${v.scenario ?? ''} ${v.kind ?? ''}`) ? null : firstInt(v.scenario ?? ''), q: v.questions ?? '' }]
    for (const { no, q } of counts) {
      if (wide.length && (q === '' || q === '-' || q === '–' || q === '0')) continue
      if (!/^\d{1,3}$/.test(q)) return fail(`Soru sayısı okunamadı: "${q}"`)
      const kind = no === null ? 'ulke_geneli' : 'meb_senaryo'
      const subject = v.subject || defaults.subject
      const key = [grade, subject.toLocaleLowerCase('tr'), term, examNo, no ?? 'g'].join('|')
      let item = items.get(key)
      if (!item) {
        item = {
          name: `${grade}. Sınıf ${subject} · ${term}. Dönem ${examNo}. Yazılı · ${no === null ? 'Ülke geneli' : `Senaryo ${no}`}`,
          kind, schoolYear: defaults.schoolYear, grade, subject, term, examNo, scenarioNo: no, examDate: null,
          source: defaults.source, sourceDate: parseDate(v.sourceDate ?? '') ?? defaults.sourceDate, rows: [],
        }
        items.set(key, item)
      }
      item.examDate ??= parseDate(v.date ?? '')
      item.rows.push({ label, code, questions: Number(q) })
      rowCount++
    }
  })
  return { items: [...items.values()], rowCount, errors }
}
