import { OUTCOME_CODE_RE } from './curriculum-catalog'

// TYMM SAYFASINDAN YAPIŞTIRMA (186) — tymm.meb.gov.tr'den kopyalanan tema
// listesi ve "Öğrenme Çıktıları ve Süreç Bileşenleri" tablosu.
//
// Okunanlar:
//   * Tema satırı:   "1. TEMA: GEOMETRİK ŞEKİLLER  36 ders saati"
//   * Çıktı satırı:  "MAT.10.1.2. Üçgenin yardımcı elemanları …" (kodla başlar)
//   * Süreç bileşeni: "a) …" ya da "a. …" (son çıktının altına)
//   * Diğer satırlar: önceki satırın devamı (hücre içi kırık satır)
// Ders dışı kod (ön ek ya da sınıf farklı) HATA olarak işaretlenir;
// sessizce atılan satır yok (exam-paste deseni).

export interface TymmTheme {
  ord: number
  name: string
  hours: number | null
}

export interface TymmOutcome {
  code: string
  themeOrd: number
  ord: number
  text: string
  processItems: { key: string; text: string }[]
}

export interface TymmPasteResult {
  themes: TymmTheme[]
  outcomes: TymmOutcome[]
  errors: { line: number; raw: string; error: string }[]
}

const THEME_RE = /^(\d{1,2})\s*\.\s*tema\s*[:\-–—]?\s*(.*?)\s*(?:\(?\s*(\d{1,3})\s*(?:ders\s*saati|saat)\s*\)?)?\s*$/i
const ITEM_RE = /^([a-zçğıöşü])\s*[).]\s+(.+)$/

/** "GEOMETRİK ŞEKİLLER" → "Geometrik Şekiller" (yalnız tamamı büyük harfse). */
function titleCase(s: string): string {
  if (s !== s.toLocaleUpperCase('tr')) return s
  return s
    .toLocaleLowerCase('tr')
    .split(/\s+/)
    .map(w => (w ? w[0].toLocaleUpperCase('tr') + w.slice(1) : w))
    .join(' ')
}

export function parseTymmPaste(text: string, course: { codePrefix: string; grade: number }): TymmPasteResult {
  const themes: TymmTheme[] = []
  const outcomes: TymmOutcome[] = []
  const errors: TymmPasteResult['errors'] = []
  let last: { kind: 'outcome'; o: TymmOutcome } | { kind: 'item'; o: TymmOutcome } | null = null

  const lines = text.replace(/\r/g, '').split('\n')
  lines.forEach((rawLine, i) => {
    const raw = rawLine.replace(/\t+/g, ' ').replace(/\s+/g, ' ').trim()
    if (!raw) return
    const lineNo = i + 1

    const theme = THEME_RE.exec(raw)
    if (theme) {
      const ord = Number(theme[1])
      const name = titleCase(theme[2].replace(/[\s:–—-]+$/, '').trim())
      if (!name) {
        errors.push({ line: lineNo, raw, error: 'Tema adı okunamadı.' })
        return
      }
      const hours = theme[3] ? Number(theme[3]) : null
      const existing = themes.find(t => t.ord === ord)
      if (existing) Object.assign(existing, { name, hours: hours ?? existing.hours })
      else themes.push({ ord, name, hours })
      last = null
      return
    }

    const code = OUTCOME_CODE_RE.exec(raw)
    if (code && code.index === 0) {
      const [full, prefix, grade, themeOrd, outcomeOrd] = code
      if (prefix !== course.codePrefix || Number(grade) !== course.grade) {
        errors.push({ line: lineNo, raw, error: `${full} bu derse ait değil (${course.codePrefix}.${course.grade}.… bekleniyor).` })
        last = null
        return
      }
      const body = raw.slice(full.length).replace(/^[.:\s–—-]+/, '').trim()
      let o = outcomes.find(x => x.code === full)
      if (!o) {
        o = { code: full, themeOrd: Number(themeOrd), ord: Number(outcomeOrd), text: body, processItems: [] }
        outcomes.push(o)
      } else if (body) {
        o.text = o.text ? `${o.text} ${body}` : body
      }
      last = { kind: 'outcome', o }
      return
    }

    const item = ITEM_RE.exec(raw)
    if (item && last) {
      last.o.processItems.push({ key: item[1].toLocaleLowerCase('tr'), text: item[2].trim() })
      last = { kind: 'item', o: last.o }
      return
    }

    if (last) {
      if (last.kind === 'item') {
        const it = last.o.processItems[last.o.processItems.length - 1]
        it.text = `${it.text} ${raw}`
      } else {
        last.o.text = last.o.text ? `${last.o.text} ${raw}` : raw
      }
      return
    }
    errors.push({ line: lineNo, raw, error: 'Tema ya da çıktı koduyla başlamıyor; okunmadı.' })
  })

  for (const o of outcomes) {
    if (!themes.some(t => t.ord === o.themeOrd)) {
      errors.push({ line: 0, raw: o.code, error: `${o.themeOrd}. tema yapıştırılan metinde yok; temayı da ekleyin ya da elle oluşturun.` })
    }
  }
  themes.sort((a, b) => a.ord - b.ord)
  outcomes.sort((a, b) => a.themeOrd - b.themeOrd || a.ord - b.ord)
  return { themes, outcomes, errors }
}
