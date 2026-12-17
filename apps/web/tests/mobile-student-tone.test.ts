import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { REPO_ROOT } from './helpers/repo'

// MOBİL HİTAP (mobile-app-plan §13): öğrenciye "sen". Öğrenci ekranlarındaki
// metinlerde "siz" kalıbı (deneyin, seçin, misiniz…) olmamalı. Ortak
// ekranlar useTone() ile role göre seçer (apps/mobile/src/i18n/tone.ts).
const MOBILE = join(REPO_ROOT, 'apps/mobile')
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap(e => {
    const p = join(dir, e)
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(e) ? [p] : []
  })
const STUDENT = [...files(join(MOBILE, 'src/app/(student)')), ...files(join(MOBILE, 'src/student'))]
const SIZ = /\b(deneyin|seçin|girin|açın|ekleyin|bekleyin|yazın|dokunun|kontrol edin|misiniz|bağlantınızı|kaçırmayın)\b/i

describe('öğrenci ekranlarında "sen" hitabı', () => {
  it('tarama dosya buldu', () => expect(STUDENT.length).toBeGreaterThan(10))
  it('metinlerde "siz" kalıbı yok', () => {
    const bad: string[] = []
    for (const f of STUDENT) {
      readFileSync(f, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (/^\s*(\/\/|\*|\/\*)/.test(line)) return
          for (const m of line.matchAll(/'([^']*)'|"([^"]*)"|>([^<>{}]+)</g)) {
            const text = m[1] ?? m[2] ?? m[3] ?? ''
            if (SIZ.test(text)) bad.push(`${relative(MOBILE, f)}:${i + 1}: ${text.trim()}`)
          }
        })
    }
    expect(bad).toEqual([])
  })
})
