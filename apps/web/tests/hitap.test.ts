import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MISTAKE_REASONS, REASON_ADVICE_TEACHER } from '@iz/shared/mistakes/reasons'
import { REPO_ROOT } from './helpers/repo'

// HİTAP (docs/web-ux-plan.md, H5): öğretmen ve veliye "siz", öğrenciye "sen",
// herkesin gördüğü giriş ekranlarında "siz". Kayıt ekranı aynı sayfada hem
// "Öğrencilerinizi yönetin" hem "öğretmeninden al" diyordu.
//
// Türkçede iyelik eki tamlayanla aynı yazılır ("hesabın"), o yüzden yalnız
// kesin biçimler aranır; test her karışıklığı yakalamaz.
const FORMAL = [
  'apps/web/app/(auth)',
  'apps/web/app/(dashboard)/parent',
  'apps/web/app/(dashboard)/teacher',
  'apps/web/app/admin',
  'apps/web/app/hosgeldin',
  'apps/web/app/invite',
  'apps/web/app/kurulum',
  'apps/web/components/admin',
  'apps/web/components/auth',
  'apps/web/lib/admin',
  'apps/web/lib/auth',
  'apps/web/lib/email-templates.ts',
]
const INFORMAL = [
  'apps/web/app/(dashboard)/student',
  'apps/web/components/mistakes',
  'apps/web/lib/mistakes',
  'packages/shared/src/mistakes',
  'packages/shared/src/services/student-haftam.ts',
  'packages/shared/src/services/student-mistakes.ts',
]

const word = (pattern: string) => new RegExp(`(?<!\\p{L})(?:${pattern})(?!\\p{L})`, 'giu')
const SEN = word(
  [
    '\\p{L}*(?:bilirsin|acaksın|eceksin|[ıiuü]yorsan|[ıiuü]yorsun|[iı]ysen)',
    '\\p{L}+(?:rs[ae]n|s[ae]n(?= d[ae]\\s))', // yenilersen, yenilesen de
    '(?!\\p{L}*(?:öğretmen|eğitmen|zaman|uzman|eleman))\\p{L}+m[ae]n[ıi]', // almanı, etmeni
    'süren(?= (?:bit|dol))|şifren|öğrencin',
    'm[ıiuü]s[ıiuü]n',
    'sen|seni|sana|senin',
    '(?:iste|dene|gir|seç|başla|kontrol et|davet et)(?=[.;])',
  ].join('|')
)
const SIZ = word('\\p{L}+(?:s[ıiuü]n[ıiuü]z|[ıiuü]n[ıiuü]z[ıiuü]?)|seçin|girin|yazın|çekin|ekleyin|deneyin|edin')

function files(path: string): string[] {
  const full = join(REPO_ROOT, path)
  if (statSync(full).isFile()) return [path]
  return readdirSync(full, { recursive: true, encoding: 'utf8' })
    .filter(file => /\.tsx?$/.test(file))
    .map(file => join(path, file))
}

function hits(paths: string[], pattern: RegExp) {
  return paths.flatMap(files).flatMap(file => {
    const text = readFileSync(join(REPO_ROOT, file), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, comment => comment.replace(/[^\n]/g, ' '))
      .replace(/(^|\s)\/\/.*$/gm, '$1')
    return [...text.matchAll(pattern)].map(
      match => `${file}:${text.slice(0, match.index).split('\n').length} ${match[0]}`
    )
  })
}

describe('hitap', () => {
  it('öğretmen, veli ve ortak giriş ekranlarında "sen" yok', () => {
    expect(hits(FORMAL, SEN)).toEqual([])
  })
  it('öğrenci ekranlarında "siz" yok', () => {
    expect(hits(INFORMAL, SIZ)).toEqual([])
  })
  it('Analiz önerisi öğretmene öğrencisini anlatır', () => {
    for (const reason of MISTAKE_REASONS) {
      expect(REASON_ADVICE_TEACHER[reason]).toMatch(/^Öğrencinin en sık nedeni .+: .+(?:isteyin|geçirin|gerekiyor)\.$/)
    }
  })
})
