import { examScore, group, metrics, type AssignmentInput, type CompletionInput } from './exam-metrics'
import { schoolOpening, schoolYearOf } from './exam-slots'

// SINAVA HAZIRLIK (Revize 5.0): sıradaki yazılıda ne çıkacak, ona ne kadar
// hazırız? Saf hesap; veriyi loaders/exam-prep.ts okur.
//
// 1 ÇALIŞMA = 1 test ya da 1 sayfa (ödevdeki "çalışma" ile aynı).
// RENK ÇALIŞMAYI GÖSTERİR, NOT TAHMİNİ DEĞİLDİR.

/** Eşikler tek yerde; değiştirmek için yalnız burası. */
export const PREP_THRESHOLDS = {
  /** Çözülen yüzde, bugün beklenenin en az bu oranıysa yeşil / sarı. */
  onTrack: 0.8,
  behind: 0.5,
  /** Sonuç girilince bar rengi doğrudan yüzdeden. */
  goodPercent: 80,
  midPercent: 50,
}

export type Tone = 'good' | 'mid' | 'low'
export const TONE_LABEL: Record<Tone, string> = { good: 'yolunda', mid: 'biraz geride', low: 'geride' }

export const pct = (done: number, total: number) => (total === 0 ? 0 : Math.round((done / total) * 100))

/** "35'i", "42'si", "40'ı": sayıya gelen iyelik eki. */
export function ofSuffix(n: number): string {
  if (n === 0) return "'ı"
  if (n % 100 === 0) return "'ü"
  if (n % 10 === 0) return ["'u", "'si", "'u", "'ı", "'si", "'ı", "'i", "'i", "'ı"][(n % 100) / 10 - 1]
  return ["'i", "'si", "'ü", "'ü", "'i", "'sı", "'si", "'i", "'u"][(n % 10) - 1]
}

/** Sınavdan önce: çözülen yüzde bugün beklenenle karşılaştırılır. */
export function paceTone(percent: number, expected: number): Tone {
  if (expected <= 0) return 'good'
  const r = percent / expected
  return r >= PREP_THRESHOLDS.onTrack ? 'good' : r >= PREP_THRESHOLDS.behind ? 'mid' : 'low'
}

/** Sonuç girilince: doğrudan yüzde. */
export const resultTone = (percent: number): Tone =>
  percent >= PREP_THRESHOLDS.goodPercent ? 'good' : percent >= PREP_THRESHOLDS.midPercent ? 'mid' : 'low'

const dayNum = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000
export const daysBetween = (from: string, to: string) => dayNum(to) - dayNum(from)

/**
 * BUGÜN BEKLENEN: önceki yazılıdan bu yazılıya geçen sürenin yüzdesi. İlk
 * yazılıda okulun açılışından. 5 Kasım → 12 Ocak, bugün 30 Aralık: %81.
 */
export function expectedPercent(input: { examDate: string; previousExamDate: string | null; today: string }): number {
  const opening = schoolOpening(schoolYearOf(input.examDate))
  const from = input.previousExamDate ?? (opening < input.examDate ? opening : input.today)
  const span = daysBetween(from, input.examDate)
  if (span <= 0) return 100
  return Math.max(0, Math.min(100, Math.round((daysBetween(from, input.today) / span) * 100)))
}

/** hedef: yüzdeye girer · pekistirme: girmez, adıyla durur · ek: başka dersin kitabı, artı yazar. */
export type BookPart = 'hedef' | 'pekistirme' | 'ek'

/**
 * Kitap yüzdeye girer mi? Kitap planındaki Ders / Kapsam ve Rol belirler.
 * Kapsamı seçilmemiş kitapta kitabın kendi sınıf düzeyine bakılır.
 */
export function bookPart(book: {
  scopeId: string | null
  role: string | null
  levelExam: string | null
  removed: boolean
}, exam: { scopeId: string; courseLevel: string | null }): BookPart {
  if (book.removed) return 'ek'
  const mine = book.scopeId ? book.scopeId === exam.scopeId : !exam.courseLevel || !book.levelExam || book.levelExam === exam.courseLevel
  if (!mine) return 'ek'
  return book.role === 'pekistirme' || book.role === 'yeniden_temas' ? 'pekistirme' : 'hedef'
}

export interface PrepBook {
  id: string
  title: string
  unitLabel: string
  part: BookPart
  /** "pekiştirme", "yeniden temas", "TYT kitabından ek çalışma" */
  note: string | null
}

export interface PrepSection {
  id: string
  bookId: string
  title: string
  pageStart: number | null
  pageEnd: number | null
  unitIds: string[]
  groupKey: string
  /** Alt konu (öğrenme çıktısı); null: konuya ayrılmamış sayfalar. */
  subKey: string | null
}

export interface PrepSub {
  key: string
  label: string
  questions: number | null
  hits: number | null
}

export interface PrepGroupInput {
  key: string
  name: string
  hours: number | null
  questions: number | null
  hits: number | null
  hitsTotal: number | null
  notTaught: boolean
  subs: PrepSub[]
}

export interface PrepQuestion {
  groupKey: string | null
  subKey: string | null
  points: number | null
  maxPoints: number
}

export interface Tally {
  total: number
  /** Sınava kadar çözülen (sınavdan önce: bugüne kadar). */
  done: number
  percent: number
}
export interface PrepBookLine extends Tally {
  bookId: string
  title: string
  unitLabel: string
  note: string | null
}
export interface PrepPart {
  id: string
  title: string
  /** BUGÜNKÜ durum: sınavdan sonra çözülen de sayılır. */
  done: number
  total: number
}
export interface PrepSubRow extends Tally, PrepSub {
  /** Verilen ödev (farklı birim) ve şu an ödevde olan. */
  assigned: number
  open: number
  sources: string[]
  score: { got: number | null; max: number } | null
}
export interface PrepGroup extends Tally {
  key: string
  name: string
  hours: number | null
  questions: number | null
  hits: number | null
  hitsTotal: number | null
  notTaught: boolean
  tone: Tone | null
  books: PrepBookLine[]
  reinforcement: PrepBookLine[]
  extra: PrepBookLine[]
  assigned: number
  assignedDone: number
  open: number
  score: { got: number | null; max: number } | null
  subs: PrepSubRow[]
  /** Sağ sütun: hedef kitaplar ve bölümleri, bugünkü durum. */
  study: { bookId: string; title: string; unitLabel: string; done: number; total: number; parts: PrepPart[] }[]
}

export interface ExamPrep {
  /** Toplam soru; hiç sayı yoksa null. */
  questions: number | null
  expected: number
  overall: Tally & { tone: Tone | null }
  groups: PrepGroup[]
  /** Konuya bağlanamamış soruların puanı. */
  unmatched: { got: number | null; max: number } | null
  /** En çok puanın gittiği konu. */
  worst: { key: string; name: string; lost: number; percent: number } | null
}

const pages = (s: PrepSection) => (s.pageStart !== null && s.pageEnd !== null ? `sf. ${s.pageStart}–${s.pageEnd}` : null)

export function buildExamPrep(input: {
  examDate: string
  today: string
  previousExamDate: string | null
  hasResult: boolean
  groups: PrepGroupInput[]
  books: PrepBook[]
  sections: PrepSection[]
  assignments: AssignmentInput[]
  completions: CompletionInput[]
  questions: PrepQuestion[]
}): ExamPrep {
  const byAssign = group(input.assignments, a => a.unitId)
  const byDone = group(input.completions, c => c.unitId)
  const expected = expectedPercent(input)
  const bookOf = new Map(input.books.map(b => [b.id, b]))
  const m = (secs: PrepSection[]) => metrics(new Set(secs.flatMap(s => s.unitIds)), input.examDate, byAssign, byDone)
  const tally = (secs: PrepSection[]): Tally => {
    const x = m(secs)
    return { total: x.bookUnits, done: x.completed, percent: pct(x.completed, x.bookUnits) }
  }
  const doneNow = (ids: Iterable<string>) => [...new Set(ids)].filter(u => byDone.has(u)).length

  const groups = input.groups.map((g): PrepGroup => {
    const mine = input.sections.filter(s => s.groupKey === g.key && bookOf.has(s.bookId))
    const of = (p: BookPart) => mine.filter(s => bookOf.get(s.bookId)!.part === p)
    const target = of('hedef')
    const lines = (secs: PrepSection[]): PrepBookLine[] =>
      [...group(secs, s => s.bookId)].map(([bookId, list]) => {
        const b = bookOf.get(bookId)!
        return { bookId, title: b.title, unitLabel: b.unitLabel, note: b.note, ...tally(list) }
      })
    const all = m(target)
    const total: Tally = { total: all.bookUnits, done: all.completed, percent: pct(all.completed, all.bookUnits) }
    const qs = input.questions.filter(q => q.groupKey === g.key)

    const sub = (s: PrepSub, secs: PrepSection[], score: PrepSubRow['score']): PrepSubRow => {
      const x = m(secs)
      const sources = [...group(secs, y => y.bookId)].map(([id, list]) => {
        const ranges = list.map(pages).filter(Boolean)
        return `${bookOf.get(id)!.title} · ${ranges.length ? ranges.join(', ') : `${new Set(list.flatMap(y => y.unitIds)).size} ${bookOf.get(id)!.unitLabel}`}`
      })
      return { ...s, total: x.bookUnits, done: x.completed, percent: pct(x.completed, x.bookUnits), assigned: x.assigned, open: x.openNow, sources, score }
    }
    const subs = g.subs.map(s =>
      sub(s, target.filter(x => x.subKey === s.key), examScore(qs.filter(q => q.subKey === s.key)))
    )
    const known = new Set(g.subs.map(s => s.key))
    const rest = target.filter(s => s.subKey === null || !known.has(s.subKey))
    if (rest.length && g.subs.length) subs.push(sub({ key: 'genel', label: 'Konuya ayrılmamış sayfalar', questions: null, hits: null }, rest, null))

    return {
      ...g,
      ...total,
      tone: total.total === 0 || (g.notTaught && !input.hasResult) ? null : input.hasResult ? resultTone(total.percent) : paceTone(total.percent, expected),
      books: lines(target),
      reinforcement: lines(of('pekistirme')),
      extra: lines(of('ek')).filter(l => l.done > 0),
      assigned: all.assigned,
      assignedDone: all.assignedDone,
      open: all.openNow,
      score: examScore(qs),
      subs,
      study: [...group(target, s => s.bookId)].map(([bookId, list]) => ({
        bookId,
        title: bookOf.get(bookId)!.title,
        unitLabel: bookOf.get(bookId)!.unitLabel,
        total: new Set(list.flatMap(s => s.unitIds)).size,
        done: doneNow(list.flatMap(s => s.unitIds)),
        parts: [...group(list, s => s.title)].map(([title, l]) => ({
          id: l[0].id,
          title,
          total: new Set(l.flatMap(s => s.unitIds)).size,
          done: doneNow(l.flatMap(s => s.unitIds)),
        })),
      })),
    }
  })

  // Sıra: çok soru gelen üstte; soru yoksa senaryoda çok çıkan; o da yoksa
  // ders saati çok olan. İşlenmeyen konu en altta.
  const order = (g: PrepGroup) => [g.notTaught && !input.hasResult ? 1 : 0, -(g.questions ?? -1), -(g.hits ?? -1), -(g.hours ?? -1)]
  groups.sort((a, b) => {
    const x = order(a)
    const y = order(b)
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]
    return 0
  })

  const counted = groups.filter(g => input.hasResult || !g.notTaught)
  const countedKeys = new Set(counted.map(g => g.key))
  const overall = tally(input.sections.filter(s => countedKeys.has(s.groupKey) && bookOf.get(s.bookId)?.part === 'hedef'))
  const lost = groups
    .filter(g => g.score && g.score.got !== null && g.score.got < g.score.max)
    .map(g => ({ key: g.key, name: g.name, lost: g.score!.max - g.score!.got!, percent: g.percent }))
    .sort((a, b) => b.lost - a.lost)
  const keys = new Set(groups.map(g => g.key))
  const unmatched = input.questions.filter(q => !q.groupKey || !keys.has(q.groupKey))
  return {
    questions: groups.some(g => g.questions !== null) ? groups.reduce((s, g) => s + (g.questions ?? 0), 0) : null,
    expected,
    overall: { ...overall, tone: overall.total === 0 ? null : input.hasResult ? resultTone(overall.percent) : paceTone(overall.percent, expected) },
    groups,
    unmatched: unmatched.length && unmatched.length < input.questions.length ? examScore(unmatched) : null,
    worst: lost[0] ?? null,
  }
}
